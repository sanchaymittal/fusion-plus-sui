# Sui Atomic Swap Testing Guide

This guide explains how to test the Sui atomic swap contracts converted from the original Aptos implementation.

## Prerequisites

1. **Install Sui CLI**
   ```bash
   cargo install --locked --git https://github.com/MystenLabs/sui.git --branch mainnet sui
   ```

2. **Setup Sui Wallet**
   ```bash
   sui client new-address ed25519
   sui client switch --address <your-address>
   ```

3. **Get Test SUI**
   - For testnet: Use the [Sui Discord faucet](https://discord.gg/sui)
   - For devnet: `sui client faucet`

4. **Install Dependencies**
   ```bash
   npm install
   ```

## Setup Environment

1. **Copy environment file**
   ```bash
   cp .env.example .env
   ```

2. **Configure environment variables**
   ```bash
   # Edit .env file
   SUI_NETWORK=testnet
   SUI_PRIVATE_KEY=your_base64_encoded_private_key
   SUI_PACKAGE_ID=  # Will be set after deployment
   ```

## Deployment

1. **Build the contracts**
   ```bash
   npm run build
   ```

2. **Deploy to Sui**
   ```bash
   npm run deploy
   ```

3. **Update environment with package ID**
   ```bash
   # Copy the package ID from deployment output and update .env
   SUI_PACKAGE_ID=0x...your_package_id
   ```

## Testing

### 1. Move Unit Tests
```bash
npm run test
```

### 2. TypeScript Integration Tests
```bash
npm run test:ts
```

### 3. Run All Tests
```bash
npm run test:all
```

## Test Structure

### Move Tests
- Basic contract functionality
- Timelock mechanics
- Hashlock validation (keccak256)
- Error conditions

### TypeScript Tests
The TypeScript tests simulate real-world usage patterns:

#### Basic Functionality Tests
- Secret validation with keccak256
- Timelock configuration
- Account balance queries

#### Token Operations
- Minting test tokens
- Balance verification

#### Escrow Operations
- Source escrow creation
- Withdrawal with correct secret
- Failure with wrong secret
- Unauthorized access prevention

#### Cross-Chain Simulation
- **Sui → Ethereum Swap**: Tests the flow where user locks Sui tokens and receives Ethereum USDC
- **Ethereum → Sui Swap**: Tests the reverse flow where user locks Ethereum USDC and receives Sui tokens

#### Error Handling
- Insufficient token balance
- Invalid safety deposits
- Timelock violations

## Key Features Tested

### 1. Atomic Swap Mechanics
- **Hashlock**: Uses keccak256 for cross-chain compatibility
- **Timelock**: Multi-stage time-based access control
- **Safety Deposits**: Sui coin deposits for spam prevention

### 2. Cross-Chain Compatibility
- Secret generation and validation
- Deterministic address computation
- Event emission for off-chain monitoring

### 3. Security Features
- Unauthorized access prevention
- Secret validation
- Timelock enforcement
- Rescue mechanisms after delays

## Test Scenarios

### Scenario 1: Successful Sui → Ethereum Swap
1. User creates source escrow on Sui with TEST_TOKEN
2. Resolver creates destination escrow on Ethereum with USDC
3. User reveals secret and withdraws USDC from Ethereum
4. Resolver uses secret to withdraw TEST_TOKEN from Sui

### Scenario 2: Successful Ethereum → Sui Swap
1. User creates source escrow on Ethereum with USDC
2. Resolver creates destination escrow on Sui with TEST_TOKEN
3. User reveals secret and withdraws TEST_TOKEN from Sui
4. Resolver uses secret to withdraw USDC from Ethereum

### Scenario 3: Failed Swaps
- Wrong secret provided
- Timelock violations
- Insufficient balances
- Unauthorized access attempts

## Monitoring and Debugging

### Event Monitoring
The contracts emit events for:
- Escrow creation (`SrcEscrowCreatedEvent`)
- Withdrawals (`EscrowWithdrawalEvent`)
- Factory statistics updates

### Balance Tracking
Tests track token balances throughout the swap process to verify:
- Tokens are properly locked in escrows
- Correct amounts are transferred
- Safety deposits are handled correctly

### Error Validation
Tests verify that appropriate errors are thrown for:
- Invalid secrets (`E_INVALID_SECRET`)
- Unauthorized access (`E_UNAUTHORIZED`)
- Insufficient balances (`E_INSUFFICIENT_BALANCE`)
- Time violations (`E_INVALID_TIME`)

## Troubleshooting

### Common Issues

1. **"Package not found" error**
   - Ensure `SUI_PACKAGE_ID` is correctly set in `.env`
   - Verify the package was successfully deployed

2. **"Insufficient gas" error**
   - Ensure your account has enough SUI for gas fees
   - Use the faucet to get more test SUI

3. **"Test timeout" error**
   - Some tests wait for timelocks (12 seconds)
   - Increase Jest timeout if needed

4. **"Module not found" error**
   - Ensure all dependencies are installed: `npm install`
   - Check that the Sui CLI is properly installed

### Debug Tips

1. **Check account balance**
   ```bash
   sui client balance
   ```

2. **View package objects**
   ```bash
   sui client objects --owned-by <your-address>
   ```

3. **Check transaction details**
   ```bash
   sui client tx-block <transaction-hash>
   ```

## Production Considerations

When moving to production:

1. **Use mainnet** with real SUI and proper security
2. **Implement proper key management**
3. **Add comprehensive monitoring**
4. **Set appropriate rescue delays**
5. **Implement proper access controls**
6. **Add slippage protection**
7. **Implement proper error handling and recovery**

## Performance Notes

- Sui tests are faster than Ethereum due to lower block times
- Cross-chain coordination still requires monitoring both chains
- Timelock delays are configurable per deployment
- Gas costs are generally lower on Sui compared to Ethereum