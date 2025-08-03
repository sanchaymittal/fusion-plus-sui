import 'dotenv/config'
import {expect, jest} from '@jest/globals'
import {randomBytes} from 'crypto'
import * as sha3 from 'js-sha3'

import * as sui from './sui'

jest.setTimeout(1000 * 60 * 5) // 5 minutes timeout for blockchain operations

// Test configuration
const TEST_SECRET = new TextEncoder().encode('test_secret_for_sui_atomic_swap')
const TEST_AMOUNT = 1000000 // 1M tokens
const SAFETY_DEPOSIT = 1000 // 0.001 SUI in MIST

describe('Sui Atomic Swap Tests', () => {
    beforeAll(async () => {
        console.log('🚀 Setting up Sui test environment...')

        // Check if package is deployed
        if (!process.env.SUI_PACKAGE_ID) {
            throw new Error(
                'SUI_PACKAGE_ID environment variable must be set. Deploy the package first with: sui client publish --gas-budget 100000000'
            )
        }

        console.log('✅ Sui test environment ready')
        console.log(`📦 Package ID: ${process.env.SUI_PACKAGE_ID}`)
        console.log(`🏦 Registry ID: ${process.env.SUI_ESCROW_REGISTRY_ID}`)
        console.log(`🏭 Factory ID: ${process.env.SUI_ESCROW_FACTORY_ID}`)
    })

    describe('Basic Functionality', () => {
        it('should validate secret with keccak256 hashlock', () => {
            const secret = randomBytes(32)
            const hashlock = sui.createHashlock(secret)

            // In Sui, we use keccak256 for cross-chain compatibility
            const expectedHash = new Uint8Array(sha3.keccak256.arrayBuffer(secret))

            expect(Array.from(hashlock)).toEqual(Array.from(expectedHash))
        })

        it('should create timelock configuration', () => {
            const timelocks = sui.createTimelocks()

            expect(timelocks.src_withdrawal_delay).toBe(10)
            expect(timelocks.src_public_withdrawal_delay).toBe(120)
            expect(timelocks.src_cancellation_delay).toBe(150)  // Updated value
            expect(timelocks.dst_withdrawal_delay).toBe(10)
            expect(timelocks.dst_public_withdrawal_delay).toBe(100)
            expect(timelocks.dst_cancellation_delay).toBe(110)  // Updated value
            
            // Verify cross-chain security: 40s buffer (150-110=40s)
            const crossChainBuffer = timelocks.src_cancellation_delay - timelocks.dst_cancellation_delay
            expect(crossChainBuffer).toBeGreaterThanOrEqual(30) // At least 30s for cross-chain safety
        })

        it('should connect to Sui network', async () => {
            const client = sui.SUI_CLIENT
            expect(client).toBeDefined()

            // Test a simple network call
            const chainId = await client.getChainIdentifier()
            expect(chainId).toBeDefined()

            console.log('🌐 Connected to Sui network, chain ID:', chainId)
        })
    })

    describe('Package Verification', () => {
        it('should verify deployed package exists', async () => {
            const client = sui.SUI_CLIENT
            const packageId = process.env.SUI_PACKAGE_ID!

            const packageObject = await client.getObject({
                id: packageId,
                options: {showType: true, showContent: true}
            })

            expect(packageObject.data).toBeDefined()
            expect(packageObject.data?.type).toBe('package')

            console.log('📦 Package verified:', packageId)
        })

        it('should verify shared objects exist', async () => {
            const client = sui.SUI_CLIENT

            const registryId = process.env.SUI_ESCROW_REGISTRY_ID!
            const factoryId = process.env.SUI_ESCROW_FACTORY_ID!

            const [registryObject, factoryObject] = await Promise.all([
                client.getObject({id: registryId, options: {showType: true}}),
                client.getObject({id: factoryId, options: {showType: true}})
            ])

            expect(registryObject.data).toBeDefined()
            expect(factoryObject.data).toBeDefined()

            console.log('🏦 Registry verified:', registryId)
            console.log('🏭 Factory verified:', factoryId)
        })
    })

    // TODO: Implement escrow operation tests after setting up transaction signing
    // describe('Escrow Operations', () => {
    //     // Tests will be implemented after proper key management setup
    // });

    // TODO: Implement complex flow tests after transaction signing setup
    // describe('Complete Atomic Swap Flow', () => {
    //     // Complex integration tests will be implemented after proper setup
    // });

    // TODO: Implement cross-chain simulation tests
    // describe('Cross-Chain Simulation', () => {
    //     // Cross-chain simulation tests will be implemented after proper setup
    // });

    // TODO: Implement error handling tests
    // describe('Error Handling', () => {
    //     // Error handling tests will be implemented after proper setup
    // });
})
