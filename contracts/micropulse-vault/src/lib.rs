#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, Env, String,
    Symbol, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAmount = 3,
    ServiceNotFound = 4,
    Unauthorized = 5,
    InsufficientBalance = 6,
    Overflow = 7,
    NothingToWithdraw = 8,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Service {
    pub id: Symbol,
    pub provider: Address,
    pub name: String,
    pub price_stroops: i128,
    pub total_calls: u64,
    pub total_earned: i128,
    pub active: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProtocolStats {
    pub total_services: u32,
    pub total_calls: u64,
    pub total_volume_stroops: i128,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Token,
    Admin,
    Service(Symbol),
    ServiceIds,
    UserBalance(Address),
    ProviderEarnings(Address),
    Stats,
}

#[contract]
pub struct MicroPulseVault;

#[contractimpl]
impl MicroPulseVault {
    /// Initialize the vault with the SEP-41 payment token (e.g. Native XLM SAC) and admin address.
    pub fn init(env: Env, token: Address, admin: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Token) {
            return Err(Error::AlreadyInitialized);
        }
        admin.require_auth();

        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Admin, &admin);

        let initial_stats = ProtocolStats {
            total_services: 0,
            total_calls: 0,
            total_volume_stroops: 0,
        };
        env.storage().instance().set(&DataKey::Stats, &initial_stats);
        env.storage()
            .instance()
            .set(&DataKey::ServiceIds, &Vec::<Symbol>::new(&env));

        Ok(())
    }

    /// Register a new metered API service or update an existing one owned by `provider`.
    pub fn register_service(
        env: Env,
        provider: Address,
        service_id: Symbol,
        name: String,
        price_stroops: i128,
    ) -> Result<Service, Error> {
        Self::ensure_initialized(&env)?;
        provider.require_auth();

        if price_stroops <= 0 {
            return Err(Error::InvalidAmount);
        }

        let key = DataKey::Service(service_id.clone());
        let service = if let Some(mut existing) = env.storage().persistent().get::<DataKey, Service>(&key) {
            if existing.provider != provider {
                return Err(Error::Unauthorized);
            }
            existing.name = name;
            existing.price_stroops = price_stroops;
            existing.active = true;
            existing
        } else {
            let mut ids: Vec<Symbol> = env
                .storage()
                .instance()
                .get(&DataKey::ServiceIds)
                .unwrap_or_else(|| Vec::new(&env));
            ids.push_back(service_id.clone());
            env.storage().instance().set(&DataKey::ServiceIds, &ids);

            let mut stats = Self::get_stats(env.clone());
            stats.total_services = stats.total_services.checked_add(1).ok_or(Error::Overflow)?;
            env.storage().instance().set(&DataKey::Stats, &stats);

            Service {
                id: service_id.clone(),
                provider: provider.clone(),
                name,
                price_stroops,
                total_calls: 0,
                total_earned: 0,
                active: true,
            }
        };

        env.storage().persistent().set(&key, &service);
        env.events().publish(
            (symbol_short!("mpulse"), symbol_short!("reg_svc")),
            (provider, service_id, price_stroops),
        );

        Ok(service)
    }

    /// Deposit tokens into the caller's prepaid MicroPulse vault balance.
    pub fn deposit(env: Env, payer: Address, amount: i128) -> Result<i128, Error> {
        Self::ensure_initialized(&env)?;
        payer.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        let token_addr = Self::get_token(env.clone())?;
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&payer, &env.current_contract_address(), &amount);

        let bal_key = DataKey::UserBalance(payer.clone());
        let current: i128 = env.storage().persistent().get(&bal_key).unwrap_or(0);
        let updated = current.checked_add(amount).ok_or(Error::Overflow)?;
        env.storage().persistent().set(&bal_key, &updated);

        env.events().publish(
            (symbol_short!("mpulse"), symbol_short!("deposit")),
            (payer, amount, updated),
        );

        Ok(updated)
    }

    /// Pay for `units` API calls against `service_id` using prepaid vault balance.
    pub fn pay_call(env: Env, payer: Address, service_id: Symbol, units: u32) -> Result<i128, Error> {
        Self::ensure_initialized(&env)?;
        payer.require_auth();

        if units == 0 {
            return Err(Error::InvalidAmount);
        }

        let svc_key = DataKey::Service(service_id.clone());
        let mut service: Service = env
            .storage()
            .persistent()
            .get(&svc_key)
            .ok_or(Error::ServiceNotFound)?;

        let total_cost = service
            .price_stroops
            .checked_mul(units as i128)
            .ok_or(Error::Overflow)?;

        let bal_key = DataKey::UserBalance(payer.clone());
        let current_bal: i128 = env.storage().persistent().get(&bal_key).unwrap_or(0);
        if current_bal < total_cost {
            return Err(Error::InsufficientBalance);
        }

        let new_bal = current_bal.checked_sub(total_cost).ok_or(Error::Overflow)?;
        env.storage().persistent().set(&bal_key, &new_bal);

        Self::credit_service_and_provider(&env, &svc_key, &mut service, &payer, units, total_cost)?;
        Ok(total_cost)
    }

    /// Pay for `units` API calls directly from the caller's wallet in a single atomic transaction.
    pub fn pay_direct(
        env: Env,
        payer: Address,
        service_id: Symbol,
        units: u32,
    ) -> Result<i128, Error> {
        Self::ensure_initialized(&env)?;
        payer.require_auth();

        if units == 0 {
            return Err(Error::InvalidAmount);
        }

        let svc_key = DataKey::Service(service_id.clone());
        let mut service: Service = env
            .storage()
            .persistent()
            .get(&svc_key)
            .ok_or(Error::ServiceNotFound)?;

        let total_cost = service
            .price_stroops
            .checked_mul(units as i128)
            .ok_or(Error::Overflow)?;

        let token_addr = Self::get_token(env.clone())?;
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&payer, &env.current_contract_address(), &total_cost);

        Self::credit_service_and_provider(&env, &svc_key, &mut service, &payer, units, total_cost)?;
        Ok(total_cost)
    }

    /// Withdraw all accumulated earnings for `provider`.
    pub fn withdraw_earnings(env: Env, provider: Address) -> Result<i128, Error> {
        Self::ensure_initialized(&env)?;
        provider.require_auth();

        let earn_key = DataKey::ProviderEarnings(provider.clone());
        let amount: i128 = env.storage().persistent().get(&earn_key).unwrap_or(0);
        if amount <= 0 {
            return Err(Error::NothingToWithdraw);
        }

        env.storage().persistent().set(&earn_key, &0_i128);

        let token_addr = Self::get_token(env.clone())?;
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&env.current_contract_address(), &provider, &amount);

        env.events().publish(
            (symbol_short!("mpulse"), symbol_short!("wd_earn")),
            (provider, amount),
        );

        Ok(amount)
    }

    /// Withdraw unused prepaid vault balance back to `payer`.
    pub fn withdraw_deposit(env: Env, payer: Address, amount: i128) -> Result<i128, Error> {
        Self::ensure_initialized(&env)?;
        payer.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        let bal_key = DataKey::UserBalance(payer.clone());
        let current: i128 = env.storage().persistent().get(&bal_key).unwrap_or(0);
        if current < amount {
            return Err(Error::InsufficientBalance);
        }

        let remaining = current.checked_sub(amount).ok_or(Error::Overflow)?;
        env.storage().persistent().set(&bal_key, &remaining);

        let token_addr = Self::get_token(env.clone())?;
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&env.current_contract_address(), &payer, &amount);

        env.events().publish(
            (symbol_short!("mpulse"), symbol_short!("wd_dep")),
            (payer, amount, remaining),
        );

        Ok(remaining)
    }

    // --- Read-only Views ---

    pub fn get_token(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(Error::NotInitialized)
    }

    pub fn get_user_balance(env: Env, user: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::UserBalance(user))
            .unwrap_or(0)
    }

    pub fn get_provider_earnings(env: Env, provider: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::ProviderEarnings(provider))
            .unwrap_or(0)
    }

    pub fn get_service(env: Env, service_id: Symbol) -> Result<Service, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Service(service_id))
            .ok_or(Error::ServiceNotFound)
    }

    pub fn list_services(env: Env) -> Vec<Service> {
        let ids: Vec<Symbol> = env
            .storage()
            .instance()
            .get(&DataKey::ServiceIds)
            .unwrap_or_else(|| Vec::new(&env));

        let mut services = Vec::new(&env);
        for id in ids.iter() {
            if let Some(svc) = env.storage().persistent().get(&DataKey::Service(id)) {
                services.push_back(svc);
            }
        }
        services
    }

    pub fn get_stats(env: Env) -> ProtocolStats {
        env.storage()
            .instance()
            .get(&DataKey::Stats)
            .unwrap_or(ProtocolStats {
                total_services: 0,
                total_calls: 0,
                total_volume_stroops: 0,
            })
    }

    // --- Internal Helpers ---

    fn ensure_initialized(env: &Env) -> Result<(), Error> {
        if !env.storage().instance().has(&DataKey::Token) {
            return Err(Error::NotInitialized);
        }
        Ok(())
    }

    fn credit_service_and_provider(
        env: &Env,
        svc_key: &DataKey,
        service: &mut Service,
        payer: &Address,
        units: u32,
        total_cost: i128,
    ) -> Result<(), Error> {
        service.total_calls = service
            .total_calls
            .checked_add(units as u64)
            .ok_or(Error::Overflow)?;
        service.total_earned = service
            .total_earned
            .checked_add(total_cost)
            .ok_or(Error::Overflow)?;
        env.storage().persistent().set(svc_key, service);

        let earn_key = DataKey::ProviderEarnings(service.provider.clone());
        let prev_earned: i128 = env.storage().persistent().get(&earn_key).unwrap_or(0);
        let new_earned = prev_earned.checked_add(total_cost).ok_or(Error::Overflow)?;
        env.storage().persistent().set(&earn_key, &new_earned);

        let mut stats = Self::get_stats(env.clone());
        stats.total_calls = stats
            .total_calls
            .checked_add(units as u64)
            .ok_or(Error::Overflow)?;
        stats.total_volume_stroops = stats
            .total_volume_stroops
            .checked_add(total_cost)
            .ok_or(Error::Overflow)?;
        env.storage().instance().set(&DataKey::Stats, &stats);

        env.events().publish(
            (symbol_short!("mpulse"), symbol_short!("pay_call")),
            (payer.clone(), service.id.clone(), units, total_cost),
        );

        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, Env, String};

    fn setup_env() -> (
        Env,
        MicroPulseVaultClient<'static>,
        token::Client<'static>,
        StellarAssetClient<'static>,
        Address,
        Address,
        Address,
    ) {
        let env = Env::default();
        env.mock_all_auths();

        let admin = Address::generate(&env);
        let provider = Address::generate(&env);
        let payer = Address::generate(&env);

        let token_admin = Address::generate(&env);
        let token_id = env.register_stellar_asset_contract_v2(token_admin);
        let token_client = token::Client::new(&env, &token_id.address());
        let token_admin_client = StellarAssetClient::new(&env, &token_id.address());

        let contract_id = env.register(MicroPulseVault, ());
        let client = MicroPulseVaultClient::new(&env, &contract_id);

        client.init(&token_id.address(), &admin);
        token_admin_client.mint(&payer, &10_000_000_000); // 1,000 XLM in stroops

        (
            env,
            client,
            token_client,
            token_admin_client,
            admin,
            provider,
            payer,
        )
    }

    #[test]
    fn test_full_vault_lifecycle() {
        let (env, client, token_client, _token_admin, _admin, provider, payer) = setup_env();

        let svc_id = symbol_short!("ai_sum");
        let svc = client.register_service(
            &provider,
            &svc_id,
            &String::from_str(&env, "AI Text Summarizer"),
            &100_000, // 0.01 XLM
        );
        assert_eq!(svc.price_stroops, 100_000);
        assert_eq!(client.list_services().len(), 1);

        // Deposit 5 XLM (50_000_000 stroops)
        let bal = client.deposit(&payer, &50_000_000);
        assert_eq!(bal, 50_000_000);
        assert_eq!(client.get_user_balance(&payer), 50_000_000);

        // Pay for 3 API calls (0.03 XLM)
        let cost = client.pay_call(&payer, &svc_id, &3);
        assert_eq!(cost, 300_000);
        assert_eq!(client.get_user_balance(&payer), 49_700_000);
        assert_eq!(client.get_provider_earnings(&provider), 300_000);

        // Check stats
        let stats = client.get_stats();
        assert_eq!(stats.total_services, 1);
        assert_eq!(stats.total_calls, 3);
        assert_eq!(stats.total_volume_stroops, 300_000);

        // Provider withdraws earnings
        let withdrawn = client.withdraw_earnings(&provider);
        assert_eq!(withdrawn, 300_000);
        assert_eq!(token_client.balance(&provider), 300_000);
        assert_eq!(client.get_provider_earnings(&provider), 0);

        // Payer withdraws remaining deposit
        let rem = client.withdraw_deposit(&payer, &49_700_000);
        assert_eq!(rem, 0);
        assert_eq!(token_client.balance(&payer), 10_000_000_000 - 300_000);
    }

    #[test]
    fn test_pay_direct_atomic() {
        let (env, client, token_client, _token_admin, _admin, provider, payer) = setup_env();

        let svc_id = symbol_short!("json_ext");
        client.register_service(
            &provider,
            &svc_id,
            &String::from_str(&env, "JSON Structurer"),
            &250_000, // 0.025 XLM
        );

        let cost = client.pay_direct(&payer, &svc_id, &2);
        assert_eq!(cost, 500_000);
        assert_eq!(client.get_provider_earnings(&provider), 500_000);
        assert_eq!(token_client.balance(&payer), 10_000_000_000 - 500_000);
    }

    #[test]
    #[should_panic(expected = "Error(Contract, #6)")]
    fn test_pay_call_insufficient_balance_fails() {
        let (env, client, _token_client, _token_admin, _admin, provider, payer) = setup_env();

        let svc_id = symbol_short!("ai_sum");
        client.register_service(
            &provider,
            &svc_id,
            &String::from_str(&env, "AI Text Summarizer"),
            &1_000_000,
        );

        client.deposit(&payer, &500_000);
        client.pay_call(&payer, &svc_id, &1);
    }

    #[test]
    #[should_panic(expected = "Error(Contract, #5)")]
    fn test_unauthorized_service_update_fails() {
        let (env, client, _token_client, _token_admin, _admin, provider, payer) = setup_env();

        let svc_id = symbol_short!("ai_sum");
        client.register_service(
            &provider,
            &svc_id,
            &String::from_str(&env, "AI Text Summarizer"),
            &100_000,
        );

        // Different caller tries to hijack the service ID
        client.register_service(
            &payer,
            &svc_id,
            &String::from_str(&env, "Hijacked"),
            &999_999,
        );
    }
}
