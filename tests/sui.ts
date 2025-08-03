import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Secp256r1Keypair } from '@mysten/sui/keypairs/secp256r1';
import { Secp256k1Keypair } from '@mysten/sui/keypairs/secp256k1';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';
import { Transaction } from '@mysten/sui/transactions';
import { fromB64 } from '@mysten/sui/utils';
import * as sha3 from 'js-sha3';
import * as dotenv from 'dotenv';

dotenv.config();

// Sui network configuration
const NETWORK = process.env.SUI_NETWORK || 'testnet';
const SUI_CLIENT = new SuiClient({ url: getFullnodeUrl(NETWORK as any) });

// Test account setup with transaction signing capability
let keypair: Ed25519Keypair | Secp256r1Keypair | Secp256k1Keypair | null = null;
let account: string;

try {
    const privateKey = process.env.SUI_PRIVATE_KEY;
    if (privateKey && privateKey.startsWith('suiprivkey')) {
        // Use the new SDK to decode the bech32-encoded private key
        const { scheme, secretKey } = decodeSuiPrivateKey(privateKey);
        
        // Use scheme to choose the correct key pair
        switch (scheme) {
            case 'ED25519':
                keypair = Ed25519Keypair.fromSecretKey(secretKey);
                break;
            case 'Secp256r1':
                keypair = Secp256r1Keypair.fromSecretKey(secretKey);
                break;
            case 'Secp256k1':
                keypair = Secp256k1Keypair.fromSecretKey(secretKey);
                break;
            default:
                throw new Error(`Unsupported key pair scheme: ${scheme}`);
        }
        
        account = keypair.getPublicKey().toSuiAddress();
        console.log('✅ Keypair loaded for transaction signing');
        console.log(`🔑 Key scheme: ${scheme}`);
        console.log(`📍 Account address: ${account}`);
    } else {
        // Fallback to address-only mode
        account = process.env.SUI_ACCOUNT_ADDRESS || '0x2a24b8608a55126a95296d4056d7c93048b4c6fc6e64a2076936849fa2f182e8';
        console.warn('⚠️ No valid private key found, running in read-only mode');
    }
} catch (error) {
    console.warn('Warning: Could not setup keypair for transaction signing:', error);
    account = process.env.SUI_ACCOUNT_ADDRESS || '0x2a24b8608a55126a95296d4056d7c93048b4c6fc6e64a2076936849fa2f182e8';
}

// Package and module addresses (will be set after deployment)
let PACKAGE_ID = process.env.SUI_PACKAGE_ID || '';
const ESCROW_CORE_MODULE = `${PACKAGE_ID}::escrow_core`;
const ESCROW_FACTORY_MODULE = `${PACKAGE_ID}::escrow_factory`;
const TIMELOCK_MODULE = `${PACKAGE_ID}::timelock`;
const TEST_TOKEN_MODULE = `${PACKAGE_ID}::test_token`;

// Shared object IDs (from environment variables)
let ESCROW_REGISTRY_ID = process.env.SUI_ESCROW_REGISTRY_ID || '';
let ESCROW_FACTORY_ID = process.env.SUI_ESCROW_FACTORY_ID || '';
let TEST_TOKEN_TREASURY_ID = process.env.SUI_TREASURY_CAP_ID || '';

// Test constants
const TEST_AMOUNT = 1000000; // 1M tokens
const SAFETY_DEPOSIT = 1000; // 0.001 SUI in MIST
const SECRET = new TextEncoder().encode('test_secret_for_atomic_swap_123');

// Utility functions  
function createHashlock(secret: Uint8Array): Uint8Array {
    return new Uint8Array(sha3.keccak256.arrayBuffer(secret));
}

function createTimelocks() {
    return {
        src_withdrawal_delay: 10,
        src_public_withdrawal_delay: 120,
        src_cancellation_delay: 150,  // Increased to ensure 30+ second buffer
        src_public_cancellation_delay: 151,
        dst_withdrawal_delay: 10,
        dst_public_withdrawal_delay: 100,
        dst_cancellation_delay: 110   // Ensures 40 second buffer (150-110=40s)
    };
}

// Initialize the Sui environment
async function initializeSuiEnvironment(): Promise<void> {
    console.log('🚀 Initializing Sui environment...');
    console.log(`Account: ${account}`);
    console.log(`Network: ${NETWORK}`);
    
    // Check account balance
    const balance = await SUI_CLIENT.getBalance({ owner: account });
    console.log(`SUI Balance: ${balance.totalBalance} MIST`);
    
    if (parseInt(balance.totalBalance) < 1000000000) { // Less than 1 SUI
        throw new Error('Insufficient SUI balance for testing. Please fund the account.');
    }
}

// Deploy the Sui package
async function deployPackage(): Promise<string> {
    console.log('📦 Deploying Sui package...');
    
    const tx = new Transaction();
    
    // Note: In a real scenario, you would use sui client publish command
    // This is a placeholder for the deployment logic
    // You would typically run: sui client publish --gas-budget 100000000
    
    throw new Error('Package deployment should be done via CLI: sui client publish --gas-budget 100000000');
}

// Initialize escrow registry
async function initializeEscrowRegistry(): Promise<string> {
    console.log('🏦 Initializing escrow registry...');
    
    const tx = new Transaction();
    
    tx.moveCall({
        target: `${ESCROW_CORE_MODULE}::initialize`,
        arguments: []
    });
    
    const result = await SUI_CLIENT.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
            showEffects: true,
            showEvents: true,
            showObjectChanges: true
        }
    });
    
    // Extract the registry object ID from created objects
    const registryId = result.objectChanges?.find(
        change => change.type === 'created' && change.objectType.includes('EscrowRegistry')
    )?.objectId;
    
    if (!registryId) {
        throw new Error('Failed to create escrow registry');
    }
    
    console.log(`✅ Escrow registry created: ${registryId}`);
    return registryId;
}

// Initialize escrow factory
async function initializeEscrowFactory(): Promise<string> {
    console.log('🏭 Initializing escrow factory...');
    
    const tx = new Transaction();
    
    tx.moveCall({
        target: `${ESCROW_FACTORY_MODULE}::initialize`,
        arguments: [
            tx.pure.u64(3600), // src_rescue_delay (1 hour)
            tx.pure.u64(7200)  // dst_rescue_delay (2 hours)
        ]
    });
    
    const result = await SUI_CLIENT.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
            showEffects: true,
            showEvents: true,
            showObjectChanges: true
        }
    });
    
    // Extract the factory object ID from created objects
    const factoryId = result.objectChanges?.find(
        change => change.type === 'created' && change.objectType.includes('EscrowFactory')
    )?.objectId;
    
    if (!factoryId) {
        throw new Error('Failed to create escrow factory');
    }
    
    console.log(`✅ Escrow factory created: ${factoryId}`);
    return factoryId;
}

// Initialize test token
async function initializeTestToken(): Promise<string> {
    console.log('🪙 Initializing test token...');
    
    // The test token is initialized automatically via init function
    // We need to find the treasury cap object
    const objects = await SUI_CLIENT.getOwnedObjects({
        owner: account,
        filter: {
            StructType: `${TEST_TOKEN_MODULE}::TreasuryCap`
        }
    });
    
    if (objects.data.length === 0) {
        throw new Error('Test token treasury not found. Make sure the package is deployed.');
    }
    
    const treasuryId = objects.data[0].data?.objectId;
    if (!treasuryId) {
        throw new Error('Failed to get treasury ID');
    }
    
    console.log(`✅ Test token treasury found: ${treasuryId}`);
    return treasuryId;
}

// Mint test tokens
async function mintTestTokens(amount: number): Promise<void> {
    if (!keypair) {
        throw new Error('Keypair not available for transaction signing');
    }

    console.log(`🪙 Minting ${amount} test tokens...`);
    
    const tx = new Transaction();
    
    tx.moveCall({
        target: `${TEST_TOKEN_MODULE}::mint`,
        arguments: [
            tx.object(TEST_TOKEN_TREASURY_ID),
            tx.pure.u64(amount),
            tx.pure.address(account)
        ]
    });
    
    const result = await SUI_CLIENT.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
            showEffects: true
        }
    });
    
    if (result.effects?.status?.status !== 'success') {
        throw new Error('Failed to mint test tokens');
    }
    
    console.log(`✅ Minted ${amount} test tokens`);
}

// Validate secret against hashlock
function validateSecret(secret: Uint8Array, hashlock: Uint8Array): boolean {
    const secretHash = new Uint8Array(sha3.keccak256.arrayBuffer(secret));
    return Array.from(secretHash).every((byte, index) => byte === hashlock[index]);
}

// Create source escrow
async function createSourceEscrow(
    orderHash: Uint8Array,
    hashlock: Uint8Array,
    amount: number,
    safetyDeposit: number,
    escrowType: 'source' | 'destination' = 'source'
): Promise<string> {
    if (!keypair) {
        throw new Error('Keypair not available for transaction signing');
    }

    console.log(`🏦 Creating ${escrowType} escrow...`);
    
    const tx = new Transaction();
    const timelocks = createTimelocks();
    
    // Split SUI for safety deposit
    const [suiCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(safetyDeposit)]);
    
    // Get test token coins
    const testTokenCoins = await SUI_CLIENT.getCoins({
        owner: account,
        coinType: `${TEST_TOKEN_MODULE}::TEST_TOKEN`
    });
    
    if (testTokenCoins.data.length === 0) {
        throw new Error('No test tokens available. Please mint some first.');
    }
    
    const tokenCoin = testTokenCoins.data[0].coinObjectId;
    
    // Create order data
    const orderData = tx.moveCall({
        target: `${ESCROW_FACTORY_MODULE}::new_order_data`,
        arguments: [
            tx.pure.vector('u8', Array.from(orderHash)),
            tx.pure.address(account), // maker
            tx.pure.address(account), // receiver
            tx.pure.string('TEST_TOKEN'), // maker_asset
            tx.pure.string('DST_TOKEN'), // taker_asset
            tx.pure.u64(amount), // making_amount
            tx.pure.u64(amount)  // taking_amount
        ]
    });
    
    // Create escrow args
    const escrowArgs = tx.moveCall({
        target: `${ESCROW_FACTORY_MODULE}::new_src_escrow_args`,
        arguments: [
            tx.pure.vector('u8', Array.from(orderHash)),
            tx.pure.vector('u8', Array.from(hashlock)),
            tx.pure.u64(1), // dst_chain_id
            tx.pure.string('DST_TOKEN'), // dst_token
            tx.pure.u64(safetyDeposit), // src_safety_deposit
            tx.pure.u64(safetyDeposit), // dst_safety_deposit
            tx.moveCall({
                target: `${TIMELOCK_MODULE}::new`,
                arguments: [
                    tx.pure.u32(timelocks.src_withdrawal_delay),
                    tx.pure.u32(timelocks.src_public_withdrawal_delay),
                    tx.pure.u32(timelocks.src_cancellation_delay),
                    tx.pure.u32(timelocks.src_public_cancellation_delay),
                    tx.pure.u32(timelocks.dst_withdrawal_delay),
                    tx.pure.u32(timelocks.dst_public_withdrawal_delay),
                    tx.pure.u32(timelocks.dst_cancellation_delay)
                ]
            })
        ]
    });
    
    // Create the escrow
    tx.moveCall({
        target: `${ESCROW_FACTORY_MODULE}::create_src_escrow`,
        typeArguments: [`${TEST_TOKEN_MODULE}::TEST_TOKEN`],
        arguments: [
            tx.object(ESCROW_FACTORY_ID),
            tx.object(ESCROW_REGISTRY_ID),
            tx.object(tokenCoin),
            suiCoin,
            orderData,
            tx.pure.address(account), // taker
            tx.pure.u64(amount), // making_amount
            tx.pure.u64(amount), // taking_amount
            escrowArgs,
            tx.object('0x6') // clock
        ]
    });
    
    const result = await SUI_CLIENT.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
            showEffects: true,
            showEvents: true,
            showObjectChanges: true
        }
    });
    
    if (result.effects?.status?.status !== 'success') {
        throw new Error('Failed to create source escrow');
    }
    
    // Extract escrow ID from events
    const escrowEvent = result.events?.find(event => 
        event.type.includes('SrcEscrowCreatedEvent')
    );
    
    if (!escrowEvent) {
        throw new Error('Escrow creation event not found');
    }
    
    const escrowId = (escrowEvent.parsedJson as any)?.escrow_id;
    console.log(`✅ Source escrow created: ${escrowId}`);
    return escrowId;
}

// Withdraw from escrow
async function withdrawFromEscrow(
    escrowId: string,
    secret: Uint8Array,
    recipient: string
): Promise<void> {
    if (!keypair) {
        throw new Error('Keypair not available for transaction signing');
    }

    console.log(`💰 Withdrawing from escrow: ${escrowId}`);
    
    const tx = new Transaction();
    
    tx.moveCall({
        target: `${ESCROW_CORE_MODULE}::withdraw`,
        typeArguments: [`${TEST_TOKEN_MODULE}::TEST_TOKEN`],
        arguments: [
            tx.object(escrowId),
            tx.pure.vector('u8', Array.from(secret)),
            tx.pure.address(recipient),
            tx.object('0x6') // clock
        ]
    });
    
    const result = await SUI_CLIENT.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
            showEffects: true,
            showEvents: true
        }
    });
    
    if (result.effects?.status?.status !== 'success') {
        throw new Error('Failed to withdraw from escrow');
    }
    
    console.log(`✅ Successfully withdrew from escrow`);
}

// Get account balances
async function getAccountBalances(): Promise<{sui: string, testToken: string}> {
    const suiBalance = await SUI_CLIENT.getBalance({ owner: account });
    
    const testTokenBalance = await SUI_CLIENT.getBalance({
        owner: account,
        coinType: `${TEST_TOKEN_MODULE}::TEST_TOKEN`
    });
    
    return {
        sui: suiBalance.totalBalance,
        testToken: testTokenBalance.totalBalance
    };
}

// Test atomic swap flow
async function testAtomicSwapFlow(): Promise<void> {
    console.log('🚀 Starting atomic swap test flow...');
    
    // Generate test data
    const orderHash = new TextEncoder().encode('test_order_hash_123456789012345678901234');
    const hashlock = createHashlock(SECRET);
    
    console.log('📊 Initial balances:');
    const initialBalances = await getAccountBalances();
    console.log(`  SUI: ${initialBalances.sui} MIST`);
    console.log(`  TEST_TOKEN: ${initialBalances.testToken}`);
    
    // Mint test tokens if needed
    if (parseInt(initialBalances.testToken) < TEST_AMOUNT) {
        await mintTestTokens(TEST_AMOUNT * 2);
    }
    
    // Create source escrow
    const escrowId = await createSourceEscrow(
        orderHash,
        hashlock,
        TEST_AMOUNT,
        SAFETY_DEPOSIT
    );
    
    console.log('📊 Balances after escrow creation:');
    const midBalances = await getAccountBalances();
    console.log(`  SUI: ${midBalances.sui} MIST`);
    console.log(`  TEST_TOKEN: ${midBalances.testToken}`);
    
    // Wait a moment to ensure timelock passes
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Withdraw from escrow
    await withdrawFromEscrow(escrowId, SECRET, account);
    
    console.log('📊 Final balances:');
    const finalBalances = await getAccountBalances();
    console.log(`  SUI: ${finalBalances.sui} MIST`);
    console.log(`  TEST_TOKEN: ${finalBalances.testToken}`);
    
    console.log('🎉 Atomic swap test completed successfully!');
}

// Setup function
async function setupSuiTest(): Promise<void> {
    console.log('🔧 Setting up Sui test environment...');
    
    if (!PACKAGE_ID) {
        throw new Error('PACKAGE_ID environment variable must be set. Deploy the package first.');
    }
    
    await initializeSuiEnvironment();
    
    try {
        ESCROW_REGISTRY_ID = await initializeEscrowRegistry();
        ESCROW_FACTORY_ID = await initializeEscrowFactory();
        TEST_TOKEN_TREASURY_ID = await initializeTestToken();
        
        console.log('✅ Sui test environment setup complete!');
        console.log(`Registry ID: ${ESCROW_REGISTRY_ID}`);
        console.log(`Factory ID: ${ESCROW_FACTORY_ID}`);
        console.log(`Treasury ID: ${TEST_TOKEN_TREASURY_ID}`);
        
    } catch (error) {
        console.error('❌ Failed to setup Sui test environment:', error);
        throw error;
    }
}

export {
    SUI_CLIENT,
    keypair,
    account,
    PACKAGE_ID,
    setupSuiTest,
    testAtomicSwapFlow,
    createSourceEscrow,
    withdrawFromEscrow,
    getAccountBalances,
    mintTestTokens,
    createHashlock,
    createTimelocks,
    validateSecret,
    SECRET,
    TEST_AMOUNT,
    SAFETY_DEPOSIT
};