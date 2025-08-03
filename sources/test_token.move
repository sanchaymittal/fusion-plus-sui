/// Test token module for testing atomic swap functionality
module fusion_plus_sui::test_token {
    use sui::coin::{Self, Coin, TreasuryCap};
    use std::option;

    /// Test token witness
    public struct TEST_TOKEN has drop {}

    /// Initialize the test token
    fun init(witness: TEST_TOKEN, ctx: &mut sui::tx_context::TxContext) {
        let (treasury_cap, metadata) = coin::create_currency<TEST_TOKEN>(
            witness,
            9, // decimals
            b"TEST", // symbol
            b"Test Token", // name
            b"Test token for atomic swaps", // description
            option::none(), // icon_url
            ctx
        );

        sui::transfer::public_freeze_object(metadata);
        sui::transfer::public_transfer(treasury_cap, sui::tx_context::sender(ctx));
    }

    /// Mint test tokens
    public entry fun mint(
        treasury_cap: &mut TreasuryCap<TEST_TOKEN>,
        amount: u64,
        recipient: address,
        ctx: &mut sui::tx_context::TxContext
    ) {
        coin::mint_and_transfer(treasury_cap, amount, recipient, ctx);
    }

    /// Burn test tokens
    public entry fun burn(
        treasury_cap: &mut TreasuryCap<TEST_TOKEN>, 
        coin: Coin<TEST_TOKEN>
    ) {
        coin::burn(treasury_cap, coin);
    }
}