# Fusion Plus Sui

Cross-chain atomic swap implementation for Sui blockchain with hashlock and timelock functionality.

## Overview

This project provides a complete atomic swap solution for cross-chain transactions on Sui, converted from the original Aptos implementation. The core functionality includes:

- **Hashlock validation**: Secret-based unlocking mechanism
- **Timelock controls**: Multi-stage time-based access controls  
- **Cross-chain coordination**: Source and destination chain escrow management
- **Emergency rescue**: Time-delayed fund recovery mechanisms

## Key Features

### Atomic Swaps
- Hash-time-locked contracts (HTLC) for secure cross-chain swaps
- Secret-based withdrawal with keccak256 hashing
- Maker/taker role separation

### Timelock System
- Multiple stages for source and destination chains
- Configurable delays for withdrawal, cancellation, and rescue operations
- Time-based access control using Sui's Clock object

### Sui-Specific Improvements
- Uses Sui's object model for improved composability
- Shared objects for concurrent access
- Balance-based token handling for better security
- Event emission for transaction tracking

## Contract Architecture

### Core Modules

1. **timelock.move** - Time-based access control
2. **escrow_core.move** - Core escrow functionality with hashlock validation
3. **escrow_factory.move** - Factory for creating and managing escrows

### Key Differences from Aptos Version

- **Removed CREATE2**: Simplified addressing without deterministic contract creation
- **Sui Object Model**: Uses UID/ID instead of resource accounts
- **Clock Integration**: Uses Sui's Clock object for timestamp access
- **Balance Management**: Uses Balance<T> instead of Coin for internal storage
- **Shared Objects**: Enables concurrent access patterns

## Usage

### Prerequisites

Install Sui CLI:
```bash
cargo install --locked --git https://github.com/MystenLabs/sui.git --branch devnet sui
```

### Building

```bash
sui move build
```

### Testing

```bash
sui move test
```

### Deployment

```bash
sui client publish --gas-budget 100000000
```

## Basic Workflow

1. **Initialize System**: Deploy registry and factory contracts
2. **Create Source Escrow**: Lock tokens with hashlock on source chain  
3. **Create Destination Escrow**: Lock tokens on destination chain
4. **Execute Swap**: Reveal secret to withdraw from destination, then source
5. **Alternative**: Cancel or rescue after timelock periods

## Security Features

- **Secret Validation**: keccak256 hashlock verification
- **Time Constraints**: Multiple timelock stages prevent premature actions
- **Role-Based Access**: Maker/taker separation with proper authorization
- **Emergency Rescue**: Time-delayed recovery for stuck funds

## Events

The contracts emit comprehensive events for:
- Escrow creation and completion
- Withdrawals with secret revelation  
- Cancellations and rescue operations
- Cross-chain coordination data

## License

This project maintains the same license as the original Aptos implementation.