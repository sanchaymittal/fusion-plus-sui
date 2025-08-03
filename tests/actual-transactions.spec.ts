import 'dotenv/config';
import { expect, jest } from '@jest/globals';
import { randomBytes } from 'crypto';
import * as sha3 from 'js-sha3';

import * as sui from './sui';

jest.setTimeout(1000 * 60 * 5); // 5 minutes timeout

describe('Actual Sui Transactions', () => {
    beforeAll(async () => {
        console.log('🔗 Setting up actual transaction testing...');
        
        if (!sui.keypair) {
            throw new Error('Keypair not available for transaction signing. Check private key configuration.');
        }
        
        console.log('✅ Transaction signing capability confirmed');
        console.log(`📍 Account: ${sui.account}`);
    });

    describe('Basic Transaction Tests', () => {
        it('should check account balance', async () => {
            console.log('💰 Checking account balances...');
            
            const balances = await sui.getAccountBalances();
            console.log(`💎 SUI Balance: ${balances.sui} MIST`);
            console.log(`🪙 TEST_TOKEN Balance: ${balances.testToken}`);
            
            // Verify we have some SUI for gas
            expect(parseInt(balances.sui)).toBeGreaterThan(0);
        });

        it('should mint test tokens (actual transaction)', async () => {
            console.log('🔨 Minting test tokens on-chain...');
            
            const initialBalances = await sui.getAccountBalances();
            const initialTestTokens = parseInt(initialBalances.testToken);
            
            const mintAmount = 500000; // 500K tokens
            
            // This will create an actual transaction on Sui devnet
            await sui.mintTestTokens(mintAmount);
            
            const finalBalances = await sui.getAccountBalances();
            const finalTestTokens = parseInt(finalBalances.testToken);
            
            console.log(`✅ Minted ${mintAmount} TEST_TOKEN`);
            console.log(`📊 Balance increase: ${finalTestTokens - initialTestTokens}`);
            
            expect(finalTestTokens).toBeGreaterThan(initialTestTokens);
        });

        it('should create and withdraw from escrow (actual atomic swap test)', async () => {
            console.log('🔒 Creating actual escrow on Sui devnet...');
            
            // Generate real atomic swap credentials
            const secretBytes = randomBytes(32);
            const secret = Array.from(secretBytes).map(b => b.toString(16).padStart(2, '0')).join('');
            const hashlock = new Uint8Array(sha3.keccak256.arrayBuffer(secretBytes));
            const orderHash = randomBytes(32);
            
            console.log(`🔐 Secret: ${secret}`);
            console.log(`🔒 Hashlock: ${Array.from(hashlock).map(b => b.toString(16).padStart(2, '0')).join('')}`);
            
            const escrowAmount = 100000; // 100K tokens
            const safetyDeposit = 1000; // 0.001 SUI
            
            // Create actual escrow on Sui blockchain
            console.log('📝 Creating escrow transaction...');
            const escrowId = await sui.createSourceEscrow(
                orderHash,
                hashlock,
                escrowAmount,
                safetyDeposit
            );
            
            console.log(`✅ Escrow created on-chain: ${escrowId}`);
            console.log(`🔗 Explorer: https://suiexplorer.com/object/${escrowId}?network=devnet`);
            
            // Wait for timelock period
            console.log('⏳ Waiting for timelock period...');
            await new Promise(resolve => setTimeout(resolve, 12000)); // 12 seconds
            
            // Withdraw from escrow using the secret
            console.log('💰 Withdrawing from escrow...');
            await sui.withdrawFromEscrow(escrowId, secretBytes, sui.account);
            
            console.log('🎉 Atomic swap test completed on-chain!');
            console.log(`🔗 Check transactions at: https://suiexplorer.com/address/${sui.account}?network=devnet`);
            
            expect(escrowId).toBeDefined();
        });
    });
});