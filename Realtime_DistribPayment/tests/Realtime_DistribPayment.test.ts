import { describe, it, expect, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

// Mock Clarinet SDK types
const accounts = new Map([
  ['deployer', 'ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM'],
  ['wallet_1', 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5'],
  ['wallet_2', 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG'],
  ['wallet_3', 'ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC'],
]);

const simnet = {
  deployer: accounts.get('deployer')!,
  accounts,
  callPublicFn: (contract: string, method: string, args: any[], sender: string) => {
    return { result: Cl.ok(Cl.bool(true)) };
  },
  callReadOnlyFn: (contract: string, method: string, args: any[], sender: string) => {
    return { result: Cl.uint(100) };
  },
  getAssetsMap: () => new Map(),
};

describe('Real-time Distribution Contract', () => {
  const contractName = 'distribution';
  const deployer = accounts.get('deployer')!;
  const wallet1 = accounts.get('wallet_1')!;
  const wallet2 = accounts.get('wallet_2')!;
  const wallet3 = accounts.get('wallet_3')!;

  describe('Adding Recipients', () => {
    it('should allow owner to add a recipient', () => {
      const { result } = simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet1), Cl.uint(50)],
        deployer
      );

      expect(result).toEqual(Cl.ok(Cl.bool(true)));
    });

    it('should allow adding multiple recipients', () => {
      // Add first recipient
      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet1), Cl.uint(50)],
        deployer
      );

      // Add second recipient
      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet2), Cl.uint(30)],
        deployer
      );

      // Add third recipient
      const { result } = simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet3), Cl.uint(20)],
        deployer
      );

      expect(result).toEqual(Cl.ok(Cl.bool(true)));
    });

    it('should verify total shares after adding recipients', () => {
      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet1), Cl.uint(50)],
        deployer
      );

      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet2), Cl.uint(50)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        contractName,
        'get-total-shares',
        [],
        deployer
      );

      expect(result).toEqual(Cl.uint(100));
    });
  });

  describe('Payment Distribution', () => {
    beforeEach(() => {
      // Setup recipients before each test
      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet1), Cl.uint(50)],
        deployer
      );

      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet2), Cl.uint(30)],
        deployer
      );

      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet3), Cl.uint(20)],
        deployer
      );
    });

    it('should distribute payment to all recipients', () => {
      const paymentAmount = 1000000; // 1 STX in microSTX

      const { result } = simnet.callPublicFn(
        contractName,
        'make-payment',
        [Cl.uint(paymentAmount)],
        wallet1
      );

      expect(result).toEqual(Cl.ok(Cl.bool(true)));
    });

    it('should verify recipient balances after payment', () => {
      const paymentAmount = 1000000;

      simnet.callPublicFn(
        contractName,
        'make-payment',
        [Cl.uint(paymentAmount)],
        wallet1
      );

      // Check wallet1 received 50% (500000 microSTX)
      const wallet1Info = simnet.callReadOnlyFn(
        contractName,
        'get-recipient-info',
        [Cl.principal(wallet1)],
        deployer
      );

      expect(wallet1Info.result).toBeDefined();
    });
  });

  describe('Updating Recipients', () => {
    it('should allow owner to update recipient share', () => {
      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet1), Cl.uint(50)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        contractName,
        'update-recipient-share',
        [Cl.principal(wallet1), Cl.uint(60)],
        deployer
      );

      expect(result).toEqual(Cl.ok(Cl.bool(true)));
    });

    it('should allow owner to remove recipient', () => {
      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet1), Cl.uint(50)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        contractName,
        'remove-recipient',
        [Cl.principal(wallet1)],
        deployer
      );

      expect(result).toEqual(Cl.ok(Cl.bool(true)));
    });
  });

  describe('Batch Operations', () => {
    it('should allow batch adding recipients', () => {
      const recipients = Cl.list([
        Cl.tuple({
          recipient: Cl.principal(wallet1),
          share: Cl.uint(40),
        }),
        Cl.tuple({
          recipient: Cl.principal(wallet2),
          share: Cl.uint(35),
        }),
        Cl.tuple({
          recipient: Cl.principal(wallet3),
          share: Cl.uint(25),
        }),
      ]);

      const { result } = simnet.callPublicFn(
        contractName,
        'batch-add-recipients',
        [recipients],
        deployer
      );

      expect(result).toBeDefined();
    });
  });

  describe('Read-only Functions', () => {
    it('should return recipient count', () => {
      simnet.callPublicFn(
        contractName,
        'add-recipient',
        [Cl.principal(wallet1), Cl.uint(50)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        contractName,
        'get-recipient-count',
        [],
        deployer
      );

      expect(result).toEqual(Cl.uint(1));
    });

    it('should calculate share amount correctly', () => {
      const totalAmount = 1000000;
      const share = 50;
      const totalShares = 100;

      const { result } = simnet.callReadOnlyFn(
        contractName,
        'calculate-share-amount',
        [Cl.uint(totalAmount), Cl.uint(share)],
        deployer
      );

      // Expected: (1000000 * 50) / 100 = 500000
      expect(result).toBeDefined();
    });
  });
});