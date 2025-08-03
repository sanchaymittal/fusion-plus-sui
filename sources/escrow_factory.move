/// Escrow Factory for deploying and managing cross-chain atomic swap escrows
/// Simplified version for Sui without complex auction and fee mechanisms
module fusion_plus_sui::escrow_factory {
    use std::string::String;
    use sui::object::{UID, ID};
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::clock::{Self, Clock};
    use sui::event;

    use fusion_plus_sui::escrow_core::{Self, EscrowImmutables, EscrowRegistry};
    use fusion_plus_sui::timelock::{Self, Timelocks};

    /// Error codes
    const E_INSUFFICIENT_ESCROW_BALANCE: u64 = 1;
    const E_INVALID_CREATION_TIME: u64 = 2;

    /// Factory configuration and state
    public struct EscrowFactory has key {
        id: UID,
        owner: address,
        src_rescue_delay: u64,
        dst_rescue_delay: u64,
        total_src_escrows: u64,
        total_dst_escrows: u64,
    }

    /// Configuration for creating source escrows
    public struct SrcEscrowArgs has copy, drop {
        order_hash: vector<u8>,
        hashlock: vector<u8>,
        dst_chain_id: u64,
        dst_token: String,
        src_safety_deposit: u64,
        dst_safety_deposit: u64,
        timelocks: Timelocks,
    }

    /// Helper struct for order data
    public struct OrderData has copy, drop {
        hash: vector<u8>,
        maker: address,
        receiver: address,
        maker_asset: String,
        taker_asset: String,
        making_amount: u64,
        taking_amount: u64,
    }

    // Events
    public struct SrcEscrowCreatedEvent has copy, drop {
        escrow_id: ID,
        immutables: EscrowImmutables,
        timestamp: u64,
    }

    /// Initializes the escrow factory
    public entry fun initialize(
        src_rescue_delay: u64,
        dst_rescue_delay: u64,
        ctx: &mut sui::tx_context::TxContext,
    ) {
        let admin_addr = sui::tx_context::sender(ctx);
        
        let factory = EscrowFactory {
            id: object::new(ctx),
            owner: admin_addr,
            src_rescue_delay,
            dst_rescue_delay,
            total_src_escrows: 0,
            total_dst_escrows: 0,
        };

        sui::transfer::share_object(factory);
    }

    /// Creates a source escrow with tokens provided directly
    public fun create_src_escrow<T>(
        factory: &mut EscrowFactory,
        registry: &mut EscrowRegistry,
        tokens: Coin<T>,
        safety_deposit: Coin<SUI>,
        order: OrderData,
        taker: address,
        making_amount: u64,
        _taking_amount: u64,
        args: SrcEscrowArgs,
        clock: &Clock,
        ctx: &mut sui::tx_context::TxContext,
    ) {
        // Validate token amounts
        assert!(coin::value(&tokens) >= making_amount, E_INSUFFICIENT_ESCROW_BALANCE);
        assert!(coin::value(&safety_deposit) >= args.src_safety_deposit, E_INSUFFICIENT_ESCROW_BALANCE);

        // Create escrow immutables
        let mut timelocks = args.timelocks;
        timelock::set_deployed_at(&mut timelocks, clock::timestamp_ms(clock) / 1000);
        
        let immutables = escrow_core::new_immutables(
            args.order_hash,
            args.hashlock,
            order.maker,
            taker,
            order.maker_asset,
            making_amount,
            args.src_safety_deposit,
            timelocks,
        );

        // Create the escrow using escrow_core
        let escrow_id = escrow_core::create_escrow<T>(
            immutables,
            tokens,
            safety_deposit,
            true,  // is_source = true for source escrow
            clock,
            registry,
            ctx,
        );

        // Emit creation event
        event::emit(SrcEscrowCreatedEvent {
            escrow_id,
            immutables,
            timestamp: clock::timestamp_ms(clock) / 1000,
        });

        factory.total_src_escrows = factory.total_src_escrows + 1;
    }

    // Factory functions for configuration structs
    public fun new_src_escrow_args(
        order_hash: vector<u8>,
        hashlock: vector<u8>,
        dst_chain_id: u64,
        dst_token: String,
        src_safety_deposit: u64,
        dst_safety_deposit: u64,
        timelocks: Timelocks,
    ): SrcEscrowArgs {
        SrcEscrowArgs {
            order_hash,
            hashlock,
            dst_chain_id,
            dst_token,
            src_safety_deposit,
            dst_safety_deposit,
            timelocks,
        }
    }

    public fun new_order_data(
        hash: vector<u8>,
        maker: address,
        receiver: address,
        maker_asset: String,
        taker_asset: String,
        making_amount: u64,
        taking_amount: u64,
    ): OrderData {
        OrderData {
            hash,
            maker,
            receiver,
            maker_asset,
            taker_asset,
            making_amount,
            taking_amount,
        }
    }

    // View functions
    public fun get_factory_stats(factory: &EscrowFactory): (u64, u64) {
        (factory.total_src_escrows, factory.total_dst_escrows)
    }

    public fun get_rescue_delays(factory: &EscrowFactory): (u64, u64) {
        (factory.src_rescue_delay, factory.dst_rescue_delay)
    }

    public fun get_factory_owner(factory: &EscrowFactory): address {
        factory.owner
    }
}