/**
 * transactions.js
 * Banking simulation layer and REST API-ready service abstraction.
 *
 * Designed to swap seamlessly from local in-memory simulation to a
 * Java Core OOP + REST API + JDBC + MySQL backend by toggling API_CONFIG.useRemoteApi.
 */

export const API_CONFIG = {
    useRemoteApi: false,
    baseUrl: 'http://localhost:8080/api',
    timeoutMs: 6000
};

export const QUICK_BENEFICIARIES = [
    { account: 'SB-20489112', name: 'Priya Verma' },
    { account: 'SB-30914450', name: 'Rohan Mehta' },
    { account: 'SB-44821903', name: 'Campus Hostel Trust' }
];

/**
 * Formats an amount in Indian Rupee notation.
 * @param {number} amount
 * @returns {string}
 */
export function formatINR(amount) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
}

/**
 * Computes simulated Indian currency note breakdown for visual dispensing.
 * Uses only fictional simulation denominations (500, 200, 100).
 * @param {number} amount
 * @returns {Array<{denomination: number, count: number}>}
 */
export function calculateDenominationBreakdown(amount) {
    let remaining = Math.floor(amount);
    const denominations = [500, 200, 100];
    const breakdown = [];

    for (const denom of denominations) {
        if (remaining >= denom) {
            const count = Math.floor(remaining / denom);
            remaining %= denom;
            breakdown.push({ denomination: denom, count });
        }
    }

    return breakdown;
}

/**
 * Generates a unique ATM transaction reference number.
 * @returns {string}
 */
function generateReferenceId() {
    const now = Date.now().toString().slice(-6);
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `SB${now}${rand}`;
}

/**
 * Formats a Date object for ATM receipts and statements.
 * @param {Date} date
 * @returns {{ dateStr: string, timeStr: string, fullStr: string }}
 */
export function formatTimestamp(date = new Date()) {
    const dateStr = date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
    const timeStr = date.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    return { dateStr, timeStr, fullStr: `${dateStr} ${timeStr}` };
}

class MockAccountRepository {
    constructor() {
        this.resetToDefaults();
    }

    resetToDefaults() {
        this.account = {
            accountNumber: 'SB-1094-7821',
            maskedCard: '4532 •••• •••• 8914',
            holderName: 'DEMO USER',
            accountType: 'SAVINGS',
            pin: '1234',
            balance: 25000,
            dailyWithdrawalLimit: 25000,
            withdrawnToday: 0,
            failedPinAttempts: 0,
            maxPinAttempts: 3,
            locked: false
        };

        const now = Date.now();
        this.transactions = [
            {
                id: 'SB904112',
                type: 'CASH DEPOSIT',
                direction: 'CR',
                amount: 10000,
                balanceAfter: 25000,
                timestamp: new Date(now - 86400000 * 1),
                status: 'SUCCESS',
                remarks: 'CDM Branch Deposit'
            },
            {
                id: 'SB903845',
                type: 'CASH WITHDRAWAL',
                direction: 'DR',
                amount: 2000,
                balanceAfter: 15000,
                timestamp: new Date(now - 86400000 * 3),
                status: 'SUCCESS',
                remarks: 'ATM Terminal #04'
            },
            {
                id: 'SB903219',
                type: 'FUND TRANSFER',
                direction: 'DR',
                amount: 1500,
                balanceAfter: 17000,
                timestamp: new Date(now - 86400000 * 5),
                status: 'SUCCESS',
                remarks: 'To SB-20489112'
            },
            {
                id: 'SB902701',
                type: 'OPENING BALANCE',
                direction: 'CR',
                amount: 18500,
                balanceAfter: 18500,
                timestamp: new Date(now - 86400000 * 9),
                status: 'SUCCESS',
                remarks: 'Account Credit'
            }
        ];
    }
}

export class TransactionService {
    constructor() {
        this.repo = new MockAccountRepository();
        this.atmId = 'SB-ATM-0104';
        this.branchName = 'SMART BANK MAIN CAMPUS';
        this.lastReceipt = null;
    }

    /**
     * Simulates realistic network/processing latency.
     * @param {number} ms
     */
    async _simulateDelay(ms = 650) {
        await new Promise((resolve) => setTimeout(resolve, ms));
    }

    /**
     * Optional REST API helper for future Java backend integration.
     * @param {string} endpoint
     * @param {object} payload
     */
    async _postRemote(endpoint, payload) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);
        try {
            const response = await fetch(`${API_CONFIG.baseUrl}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: controller.signal
            });
            if (!response.ok) {
                throw new Error(`API error (${response.status})`);
            }
            return await response.json();
        } finally {
            clearTimeout(timer);
        }
    }

    getCardDetails() {
        return {
            maskedCard: this.repo.account.maskedCard,
            accountNumber: this.repo.account.accountNumber,
            holderName: this.repo.account.holderName,
            accountType: this.repo.account.accountType
        };
    }

    resetPinAttempts() {
        this.repo.account.failedPinAttempts = 0;
        this.repo.account.locked = false;
    }

    /**
     * Authenticates the entered 4-digit PIN.
     * @param {string} enteredPin
     */
    async authenticatePin(enteredPin) {
        if (API_CONFIG.useRemoteApi) {
            return this._postRemote('/auth/pin', {
                cardNumber: this.repo.account.maskedCard,
                pin: enteredPin
            });
        }

        await this._simulateDelay(450);

        const acc = this.repo.account;
        if (acc.locked) {
            return {
                success: false,
                locked: true,
                attemptsRemaining: 0,
                message: 'Card temporarily locked after 3 invalid attempts. Please eject card.'
            };
        }

        if (!/^\d{4}$/.test(enteredPin)) {
            return {
                success: false,
                locked: false,
                attemptsRemaining: acc.maxPinAttempts - acc.failedPinAttempts,
                message: 'Please enter a valid 4-digit PIN.'
            };
        }

        if (enteredPin === acc.pin) {
            acc.failedPinAttempts = 0;
            return {
                success: true,
                locked: false,
                holderName: acc.holderName,
                message: 'Authentication successful.'
            };
        }

        acc.failedPinAttempts += 1;
        const remaining = Math.max(0, acc.maxPinAttempts - acc.failedPinAttempts);
        if (remaining === 0) {
            acc.locked = true;
            return {
                success: false,
                locked: true,
                attemptsRemaining: 0,
                message: 'Incorrect PIN. Card locked for security. Please eject card.'
            };
        }

        return {
            success: false,
            locked: false,
            attemptsRemaining: remaining,
            message: `Invalid PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        };
    }

    /**
     * Retrieves current account balance.
     */
    async getBalance() {
        if (API_CONFIG.useRemoteApi) {
            return this._postRemote('/accounts/balance', {
                accountNumber: this.repo.account.accountNumber
            });
        }

        await this._simulateDelay(350);
        const acc = this.repo.account;
        return {
            success: true,
            balance: acc.balance,
            accountNumber: acc.accountNumber,
            accountType: acc.accountType,
            holderName: acc.holderName,
            lastTransaction: this.repo.transactions[0] || null
        };
    }

    /**
     * Creates a structured receipt payload for printer rendering.
     */
    _createReceipt({ type, amount = null, status = 'APPROVED', remarks = '' }) {
        const now = new Date();
        const ts = formatTimestamp(now);
        const receipt = {
            receiptNo: generateReferenceId(),
            atmId: this.atmId,
            branchName: this.branchName,
            maskedCard: this.repo.account.maskedCard,
            accountNumber: this.repo.account.accountNumber,
            type,
            amount,
            balanceAfter: this.repo.account.balance,
            dateStr: ts.dateStr,
            timeStr: ts.timeStr,
            status,
            remarks
        };
        this.lastReceipt = receipt;
        return receipt;
    }

    /**
     * Generates a receipt for balance enquiry without mutating balance.
     */
    createBalanceReceipt() {
        return this._createReceipt({
            type: 'BALANCE ENQUIRY',
            amount: null,
            status: 'APPROVED',
            remarks: 'Available Balance Slip'
        });
    }

    /**
     * Processes a cash withdrawal transaction.
     * @param {number} amount
     */
    async withdraw(amount) {
        if (API_CONFIG.useRemoteApi) {
            return this._postRemote('/transactions/withdraw', {
                accountNumber: this.repo.account.accountNumber,
                amount
            });
        }

        await this._simulateDelay(950);

        const acc = this.repo.account;
        const value = Number(amount);

        if (!Number.isFinite(value) || value <= 0) {
            return { success: false, message: 'Please enter a valid withdrawal amount.' };
        }
        if (value % 100 !== 0) {
            return { success: false, message: 'Amount must be in multiples of ₹100.' };
        }
        if (value > 20000) {
            return { success: false, message: 'Single withdrawal limit is ₹20,000.' };
        }
        if (acc.withdrawnToday + value > acc.dailyWithdrawalLimit) {
            return {
                success: false,
                message: `Daily limit of ${formatINR(acc.dailyWithdrawalLimit)} exceeded.`
            };
        }
        if (value > acc.balance) {
            return { success: false, message: 'Insufficient account balance.' };
        }

        acc.balance -= value;
        acc.withdrawnToday += value;

        const refId = generateReferenceId();
        const record = {
            id: refId,
            type: 'CASH WITHDRAWAL',
            direction: 'DR',
            amount: value,
            balanceAfter: acc.balance,
            timestamp: new Date(),
            status: 'SUCCESS',
            remarks: `ATM ${this.atmId}`
        };
        this.repo.transactions.unshift(record);

        const receipt = this._createReceipt({
            type: 'CASH WITHDRAWAL',
            amount: value,
            status: 'APPROVED',
            remarks: 'Cash Dispensed'
        });

        return {
            success: true,
            message: `Please collect ${formatINR(value)} from the cash dispenser.`,
            balance: acc.balance,
            denominationBreakdown: calculateDenominationBreakdown(value),
            receipt,
            transaction: record
        };
    }

    /**
     * Processes a cash deposit transaction.
     * @param {number} amount
     */
    async deposit(amount) {
        if (API_CONFIG.useRemoteApi) {
            return this._postRemote('/transactions/deposit', {
                accountNumber: this.repo.account.accountNumber,
                amount
            });
        }

        await this._simulateDelay(950);

        const acc = this.repo.account;
        const value = Number(amount);

        if (!Number.isFinite(value) || value <= 0) {
            return { success: false, message: 'Please enter a valid deposit amount.' };
        }
        if (value % 100 !== 0) {
            return { success: false, message: 'Deposit must be in multiples of ₹100.' };
        }
        if (value > 50000) {
            return { success: false, message: 'Maximum deposit per transaction is ₹50,000.' };
        }

        acc.balance += value;

        const refId = generateReferenceId();
        const record = {
            id: refId,
            type: 'CASH DEPOSIT',
            direction: 'CR',
            amount: value,
            balanceAfter: acc.balance,
            timestamp: new Date(),
            status: 'SUCCESS',
            remarks: `ATM ${this.atmId}`
        };
        this.repo.transactions.unshift(record);

        const receipt = this._createReceipt({
            type: 'CASH DEPOSIT',
            amount: value,
            status: 'APPROVED',
            remarks: 'Cash Verified & Credited'
        });

        return {
            success: true,
            message: `${formatINR(value)} successfully credited to your account.`,
            balance: acc.balance,
            receipt,
            transaction: record
        };
    }

    /**
     * Processes a fund transfer to a recipient account.
     * @param {string} recipientAccount
     * @param {string} recipientName
     * @param {number} amount
     */
    async transfer(recipientAccount, recipientName, amount) {
        if (API_CONFIG.useRemoteApi) {
            return this._postRemote('/transactions/transfer', {
                fromAccount: this.repo.account.accountNumber,
                toAccount: recipientAccount,
                amount
            });
        }

        await this._simulateDelay(900);

        const acc = this.repo.account;
        const value = Number(amount);
        const cleanAccount = String(recipientAccount || '').trim();

        if (cleanAccount.length < 6) {
            return { success: false, message: 'Enter a valid recipient account number.' };
        }
        if (cleanAccount === acc.accountNumber) {
            return { success: false, message: 'Cannot transfer to the same source account.' };
        }
        if (!Number.isFinite(value) || value <= 0) {
            return { success: false, message: 'Enter a valid transfer amount.' };
        }
        if (value > 50000) {
            return { success: false, message: 'Maximum single transfer limit is ₹50,000.' };
        }
        if (value > acc.balance) {
            return { success: false, message: 'Insufficient account balance for transfer.' };
        }

        acc.balance -= value;

        const refId = generateReferenceId();
        const label = recipientName ? `${cleanAccount} (${recipientName})` : cleanAccount;
        const record = {
            id: refId,
            type: 'FUND TRANSFER',
            direction: 'DR',
            amount: value,
            balanceAfter: acc.balance,
            timestamp: new Date(),
            status: 'SUCCESS',
            remarks: `To ${label}`
        };
        this.repo.transactions.unshift(record);

        const receipt = this._createReceipt({
            type: 'FUND TRANSFER',
            amount: value,
            status: 'APPROVED',
            remarks: `To ${cleanAccount}`
        });

        return {
            success: true,
            message: `${formatINR(value)} transferred to ${label}.`,
            balance: acc.balance,
            receipt,
            transaction: record
        };
    }

    /**
     * Retrieves recent mini statement transactions.
     */
    async getMiniStatement() {
        if (API_CONFIG.useRemoteApi) {
            return this._postRemote('/transactions/mini-statement', {
                accountNumber: this.repo.account.accountNumber
            });
        }

        await this._simulateDelay(400);
        return {
            success: true,
            accountNumber: this.repo.account.accountNumber,
            balance: this.repo.account.balance,
            transactions: this.repo.transactions.slice(0, 6)
        };
    }

    /**
     * Changes the session ATM PIN after validating the current PIN.
     * @param {string} currentPin
     * @param {string} newPin
     * @param {string} confirmPin
     */
    async changePin(currentPin, newPin, confirmPin) {
        if (API_CONFIG.useRemoteApi) {
            return this._postRemote('/auth/change-pin', {
                accountNumber: this.repo.account.accountNumber,
                currentPin,
                newPin
            });
        }

        await this._simulateDelay(700);
        const acc = this.repo.account;

        if (currentPin !== acc.pin) {
            return { success: false, message: 'Current PIN is incorrect.' };
        }
        if (!/^\d{4}$/.test(newPin)) {
            return { success: false, message: 'New PIN must be exactly 4 digits.' };
        }
        if (newPin === currentPin) {
            return { success: false, message: 'New PIN must differ from current PIN.' };
        }
        if (newPin !== confirmPin) {
            return { success: false, message: 'New PIN and confirmation do not match.' };
        }

        acc.pin = newPin;

        const receipt = this._createReceipt({
            type: 'PIN CHANGE',
            amount: null,
            status: 'APPROVED',
            remarks: 'ATM PIN Updated Successfully'
        });

        return {
            success: true,
            message: 'Your ATM PIN has been updated for this session.',
            receipt
        };
    }
}
