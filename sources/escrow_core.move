/// Core escrow functionality for cross-chain atomic swaps
/// Handles basic escrow creation, withdrawal, cancellation, and hashlock validation
module fusion_plus_sui::escrow_core {
    use std::string::String;
    use sui::object::{UID, ID};
    use sui::balance::{Self, Balance};
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::clock::{Self, Clock};
    use sui::hash::keccak256;
    use sui::event;
    
    use fusion_plus_sui::timelock::{Self, Timelocks};

    /// Error codes
    const E_INVALID_SECRET: u64 = 2;
    const E_INSUFFICIENT_BALANCE: u64 = 4;
    const E_UNAUTHORIZED: u64 = 7;
    const E_INVALID_TIME: u64 = 9;
    const E_ALREADY_COMPLETED: u64 = 10;

    /// Represents the immutable configuration of an escrow
    public struct EscrowImmutables has copy, drop, store {
        order_hash: vector<u8>,
        hashlock: vector<u8>,  // Hash of the secret
        maker: address,
        taker: address,
        token_type: String,
        amount: u64,
        safety_deposit: u64,   // SUI coin safety deposit
        timelocks: Timelocks,
    }

    /// Represents an active escrow instance using Sui's object model
    public struct Escrow<phantom T> has key, store {
        id: UID,
        immutables: EscrowImmutables,
        locked_tokens: Balance<T>,
        safety_deposit: Balance<SUI>,
        is_completed: bool,
        is_source: bool,
    }

    /// Registry for tracking escrows
    public struct EscrowRegistry has key {
        id: UID,
        escrows: vector<ID>,
        escrow_count: u64,
    }

    // Events
    public struct EscrowCreatedEvent has copy, drop {
        escrow_id: ID,
        immutables: EscrowImmutables,
        is_source: bool,
        timestamp: u64,
    }

    public struct EscrowWithdrawalEvent has copy, drop {
        escrow_id: ID,
        secret: vector<u8>,
        recipient: address,
        amount: u64,
        timestamp: u64,
    }

    /// Initialize the escrow system
    public entry fun initialize(ctx: &mut sui::tx_context::TxContext) {
        let registry = EscrowRegistry {
            id: object::new(ctx),
            escrows: vector::empty(),
            escrow_count: 0,
        };
        sui::transfer::share_object(registry);
    }

    /// Creates a new escrow immutables configuration
    public fun new_immutables(
        order_hash: vector<u8>,
        hashlock: vector<u8>,
        maker: address,
        taker: address,
        token_type: String,
        amount: u64,
        safety_deposit: u64,
        timelocks: Timelocks,
    ): EscrowImmutables {
        EscrowImmutables {
            order_hash,
            hashlock,
            maker,
            taker,
            token_type,
            amount,
            safety_deposit,
            timelocks,
        }
    }

    /// Creates a new escrow instance
    public fun create_escrow<T>(
        immutables: EscrowImmutables,
        locked_tokens: Coin<T>,
        safety_deposit: Coin<SUI>,
        is_source: bool,
        clock: &Clock,
        registry: &mut EscrowRegistry,
        ctx: &mut sui::tx_context::TxContext,
    ): ID {
        // Validate amounts
        assert!(coin::value(&locked_tokens) >= immutables.amount, E_INSUFFICIENT_BALANCE);
        assert!(coin::value(&safety_deposit) >= immutables.safety_deposit, E_INSUFFICIENT_BALANCE);

        // Set deployment timestamp
        let mut updated_immutables = immutables;
        timelock::set_deployed_at(&mut updated_immutables.timelocks, clock::timestamp_ms(clock) / 1000);

        // Create escrow instance
        let escrow_id = object::new(ctx);
        let id = object::uid_to_inner(&escrow_id);
        
        let escrow = Escrow<T> {
            id: escrow_id,
            immutables: updated_immutables,
            locked_tokens: coin::into_balance(locked_tokens),
            safety_deposit: coin::into_balance(safety_deposit),
            is_completed: false,
            is_source,
        };

        // Register in registry
        vector::push_back(&mut registry.escrows, id);
        registry.escrow_count = registry.escrow_count + 1;

        // Emit creation event
        event::emit(EscrowCreatedEvent {
            escrow_id: id,
            immutables: updated_immutables,
            is_source,
            timestamp: clock::timestamp_ms(clock) / 1000,
        });

        // Share the escrow object
        sui::transfer::share_object(escrow);
        
        id
    }

    /// Validates that the provided secret matches the hashlock
    public fun validate_secret(secret: vector<u8>, hashlock: vector<u8>): bool {
        let secret_hash = keccak256(&secret);
        secret_hash == hashlock
    }

    /// Withdraws funds from escrow
    public entry fun withdraw<T>(
        escrow: &mut Escrow<T>,
        secret: vector<u8>,
        recipient: address,
        clock: &Clock,
        ctx: &mut sui::tx_context::TxContext,
    ) {
        let caller = sui::tx_context::sender(ctx);
        
        // Validate caller is taker
        assert!(caller == escrow.immutables.taker, E_UNAUTHORIZED);
        
        // Validate secret
        assert!(validate_secret(secret, escrow.immutables.hashlock), E_INVALID_SECRET);
        
        // Validate not already completed
        assert!(!escrow.is_completed, E_ALREADY_COMPLETED);

        // Transfer tokens to recipient
        let token_balance = balance::withdraw_all(&mut escrow.locked_tokens);
        let tokens = coin::from_balance(token_balance, ctx);
        sui::transfer::public_transfer(tokens, recipient);

        // Transfer safety deposit to caller
        let deposit_balance = balance::withdraw_all(&mut escrow.safety_deposit);
        let deposit = coin::from_balance(deposit_balance, ctx);
        sui::transfer::public_transfer(deposit, caller);

        escrow.is_completed = true;

        // Emit withdrawal event
        event::emit(EscrowWithdrawalEvent {
            escrow_id: object::uid_to_inner(&escrow.id),
            secret,
            recipient,
            amount: escrow.immutables.amount,
            timestamp: clock::timestamp_ms(clock) / 1000,
        });
    }

    /// Emergency rescue funds (after rescue delay)
    public entry fun rescue_funds<T>(
        escrow: &mut Escrow<T>,
        amount: u64,
        rescue_delay: u64,
        clock: &Clock,
        ctx: &mut sui::tx_context::TxContext,
    ) {
        let caller = sui::tx_context::sender(ctx);
        
        // Validate caller is taker
        assert!(caller == escrow.immutables.taker, E_UNAUTHORIZED);
        
        // Validate rescue time has passed
        assert!(timelock::is_rescue_time(&escrow.immutables.timelocks, rescue_delay, clock), E_INVALID_TIME);

        // Calculate rescue amount
        let available_amount = balance::value(&escrow.locked_tokens);
        let rescue_amount = if (amount > available_amount) available_amount else amount;
        
        if (rescue_amount > 0) {
            let rescued_balance = balance::split(&mut escrow.locked_tokens, rescue_amount);
            let rescued_coins = coin::from_balance(rescued_balance, ctx);
            sui::transfer::public_transfer(rescued_coins, caller);
        };
    }

    // Getters for EscrowImmutables
    public fun get_order_hash(immutables: &EscrowImmutables): vector<u8> { immutables.order_hash }
    public fun get_hashlock(immutables: &EscrowImmutables): vector<u8> { immutables.hashlock }
    public fun get_maker(immutables: &EscrowImmutables): address { immutables.maker }
    public fun get_taker(immutables: &EscrowImmutables): address { immutables.taker }
    public fun get_token_type(immutables: &EscrowImmutables): String { immutables.token_type }
    public fun get_amount(immutables: &EscrowImmutables): u64 { immutables.amount }
    public fun get_safety_deposit_amount(immutables: &EscrowImmutables): u64 { immutables.safety_deposit }
    public fun get_timelocks(immutables: &EscrowImmutables): Timelocks { immutables.timelocks }
}