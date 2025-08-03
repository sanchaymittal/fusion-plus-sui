/// Timelock module for managing time-based access control in cross-chain atomic swaps
/// Handles multiple stages of escrow lifecycle with different time constraints
module fusion_plus_sui::timelock {
    use sui::clock::{Self, Clock};

    /// Error codes
    const E_INVALID_TIME: u64 = 1;
    const E_INVALID_STAGE: u64 = 2;

    /// Timelock stages for source chain
    const STAGE_SRC_WITHDRAWAL: u8 = 0;
    const STAGE_SRC_PUBLIC_WITHDRAWAL: u8 = 1;
    const STAGE_SRC_CANCELLATION: u8 = 2;
    const STAGE_SRC_PUBLIC_CANCELLATION: u8 = 3;

    /// Timelock stages for destination chain
    const STAGE_DST_WITHDRAWAL: u8 = 4;
    const STAGE_DST_PUBLIC_WITHDRAWAL: u8 = 5;
    const STAGE_DST_CANCELLATION: u8 = 6;

    /// Represents timelock configuration for an escrow
    public struct Timelocks has copy, drop, store {
        deployed_at: u64,
        src_withdrawal_delay: u32,
        src_public_withdrawal_delay: u32,
        src_cancellation_delay: u32,
        src_public_cancellation_delay: u32,
        dst_withdrawal_delay: u32,
        dst_public_withdrawal_delay: u32,
        dst_cancellation_delay: u32,
    }

    /// Creates a new Timelocks configuration
    public fun new(
        src_withdrawal_delay: u32,
        src_public_withdrawal_delay: u32,
        src_cancellation_delay: u32,
        src_public_cancellation_delay: u32,
        dst_withdrawal_delay: u32,
        dst_public_withdrawal_delay: u32,
        dst_cancellation_delay: u32,
    ): Timelocks {
        // Validate that delays are in logical order
        assert!(src_withdrawal_delay <= src_public_withdrawal_delay, E_INVALID_TIME);
        assert!(src_public_withdrawal_delay <= src_cancellation_delay, E_INVALID_TIME);
        assert!(src_cancellation_delay <= src_public_cancellation_delay, E_INVALID_TIME);
        assert!(dst_withdrawal_delay <= dst_public_withdrawal_delay, E_INVALID_TIME);
        assert!(dst_public_withdrawal_delay <= dst_cancellation_delay, E_INVALID_TIME);

        Timelocks {
            deployed_at: 0, // Will be set when escrow is deployed
            src_withdrawal_delay,
            src_public_withdrawal_delay,
            src_cancellation_delay,
            src_public_cancellation_delay,
            dst_withdrawal_delay,
            dst_public_withdrawal_delay,
            dst_cancellation_delay,
        }
    }

    /// Sets the deployment timestamp (called when escrow is created)
    public fun set_deployed_at(timelocks: &mut Timelocks, deployed_at: u64) {
        timelocks.deployed_at = deployed_at;
    }

    /// Gets the absolute timestamp for a specific stage
    public fun get_stage_time(timelocks: &Timelocks, stage: u8): u64 {
        let delay = if (stage == STAGE_SRC_WITHDRAWAL) {
            (timelocks.src_withdrawal_delay as u64)
        } else if (stage == STAGE_SRC_PUBLIC_WITHDRAWAL) {
            (timelocks.src_public_withdrawal_delay as u64)
        } else if (stage == STAGE_SRC_CANCELLATION) {
            (timelocks.src_cancellation_delay as u64)
        } else if (stage == STAGE_SRC_PUBLIC_CANCELLATION) {
            (timelocks.src_public_cancellation_delay as u64)
        } else if (stage == STAGE_DST_WITHDRAWAL) {
            (timelocks.dst_withdrawal_delay as u64)
        } else if (stage == STAGE_DST_PUBLIC_WITHDRAWAL) {
            (timelocks.dst_public_withdrawal_delay as u64)
        } else if (stage == STAGE_DST_CANCELLATION) {
            (timelocks.dst_cancellation_delay as u64)
        } else {
            abort E_INVALID_STAGE
        };
        
        timelocks.deployed_at + delay
    }

    /// Checks if current time is after the specified stage time
    public fun is_after_stage(timelocks: &Timelocks, stage: u8, clock: &Clock): bool {
        let stage_time = get_stage_time(timelocks, stage);
        clock::timestamp_ms(clock) / 1000 >= stage_time
    }

    /// Checks if rescue period has started
    public fun is_rescue_time(timelocks: &Timelocks, rescue_delay: u64, clock: &Clock): bool {
        clock::timestamp_ms(clock) / 1000 >= timelocks.deployed_at + rescue_delay
    }

    // Getter functions
    public fun get_deployed_at(timelocks: &Timelocks): u64 { timelocks.deployed_at }
    public fun get_src_withdrawal_delay(timelocks: &Timelocks): u32 { timelocks.src_withdrawal_delay }
    public fun get_src_public_withdrawal_delay(timelocks: &Timelocks): u32 { timelocks.src_public_withdrawal_delay }
    public fun get_src_cancellation_delay(timelocks: &Timelocks): u32 { timelocks.src_cancellation_delay }
    public fun get_src_public_cancellation_delay(timelocks: &Timelocks): u32 { timelocks.src_public_cancellation_delay }
    public fun get_dst_withdrawal_delay(timelocks: &Timelocks): u32 { timelocks.dst_withdrawal_delay }
    public fun get_dst_public_withdrawal_delay(timelocks: &Timelocks): u32 { timelocks.dst_public_withdrawal_delay }
    public fun get_dst_cancellation_delay(timelocks: &Timelocks): u32 { timelocks.dst_cancellation_delay }

    // Constants for stage access
    public fun stage_src_withdrawal(): u8 { STAGE_SRC_WITHDRAWAL }
    public fun stage_src_public_withdrawal(): u8 { STAGE_SRC_PUBLIC_WITHDRAWAL }
    public fun stage_src_cancellation(): u8 { STAGE_SRC_CANCELLATION }
    public fun stage_src_public_cancellation(): u8 { STAGE_SRC_PUBLIC_CANCELLATION }
    public fun stage_dst_withdrawal(): u8 { STAGE_DST_WITHDRAWAL }
    public fun stage_dst_public_withdrawal(): u8 { STAGE_DST_PUBLIC_WITHDRAWAL }
    public fun stage_dst_cancellation(): u8 { STAGE_DST_CANCELLATION }
}