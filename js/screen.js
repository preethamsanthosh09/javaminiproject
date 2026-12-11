/**
 * screen.js
 * Renders the physically integrated 3D ATM touchscreen onto a 1024x675 CanvasTexture,
 * handles UV-mapped raycasted hover/click hitboxes, and drives the complete
 * Smart Bank UI flow across all banking states.
 */

import * as THREE from 'three';
import { formatINR, QUICK_BENEFICIARIES } from './transactions.js';

export const SCREEN_STATES = {
    WELCOME: 'WELCOME',
    INSERTING: 'INSERTING',
    PIN: 'PIN',
    MENU: 'MENU',
    BALANCE: 'BALANCE',
    WITHDRAW: 'WITHDRAW',
    WITHDRAW_COLLECT: 'WITHDRAW_COLLECT',
    DEPOSIT: 'DEPOSIT',
    TRANSFER: 'TRANSFER',
    MINI_STATEMENT: 'MINI_STATEMENT',
    CHANGE_PIN: 'CHANGE_PIN',
    PROCESSING: 'PROCESSING',
    RESULT: 'RESULT',
    EJECTING: 'EJECTING'
};

export class AtmScreen {
    /**
     * @param {object} callbacks - Event hooks wired by main.js
     */
    constructor(callbacks = {}) {
        this.callbacks = callbacks;
        this.width = 1024;
        this.height = 675;

        this.canvas = document.createElement('canvas');
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.ctx = this.canvas.getContext('2d');

        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.colorSpace = THREE.SRGBColorSpace;
        this.texture.anisotropy = 8;

        this.state = SCREEN_STATES.WELCOME;
        this.hitboxes = [];
        this.hoveredId = null;

        // UI state data
        this.pinInput = '';
        this.pinError = '';
        this.pinLocked = false;

        this.amountInput = '';
        this.formError = '';

        this.balanceData = null;
        this.statementData = null;
        this.processingMessage = 'PROCESSING TRANSACTION...';
        this.resultData = {
            success: true,
            title: 'TRANSACTION SUCCESSFUL',
            message: '',
            balance: null,
            hasReceipt: false
        };

        // Transfer state
        this.transferRecipientIndex = 0;
        this.transferCustomAccount = '';
        this.transferFocusField = 'amount'; // 'account' | 'amount'

        // Change PIN state
        this.changePinStep = 0; // 0: current, 1: new, 2: confirm
        this.changePinValues = ['', '', ''];

        this.spinnerAngle = 0;
        this.lastClockMinute = -1;

        this.render();
    }

    /**
     * Switches active screen state and re-renders.
     * @param {string} nextState
     * @param {object} payload
     */
    setState(nextState, payload = {}) {
        this.state = nextState;
        this.formError = '';
        this.hoveredId = null;

        if (nextState === SCREEN_STATES.PIN) {
            this.pinInput = '';
            this.pinError = payload.error || '';
            this.pinLocked = Boolean(payload.locked);
        } else if (nextState === SCREEN_STATES.WITHDRAW || nextState === SCREEN_STATES.DEPOSIT) {
            this.amountInput = '';
        } else if (nextState === SCREEN_STATES.TRANSFER) {
            this.amountInput = '';
            this.transferFocusField = 'amount';
        } else if (nextState === SCREEN_STATES.CHANGE_PIN) {
            this.changePinStep = 0;
            this.changePinValues = ['', '', ''];
        } else if (nextState === SCREEN_STATES.PROCESSING) {
            this.processingMessage = payload.message || 'PROCESSING TRANSACTION...';
        } else if (nextState === SCREEN_STATES.BALANCE) {
            this.balanceData = payload;
        } else if (nextState === SCREEN_STATES.MINI_STATEMENT) {
            this.statementData = payload;
        } else if (nextState === SCREEN_STATES.RESULT) {
            this.resultData = payload;
        }

        this.render();
    }

    /**
     * Advances spinner/clock animations cleanly when needed.
     * @param {number} dt
     */
    tick(dt) {
        if (this.state === SCREEN_STATES.PROCESSING || this.state === SCREEN_STATES.INSERTING || this.state === SCREEN_STATES.EJECTING) {
            this.spinnerAngle = (this.spinnerAngle + dt * 5.2) % (Math.PI * 2);
            this.render();
            return;
        }

        const minute = new Date().getMinutes();
        if (minute !== this.lastClockMinute) {
            this.lastClockMinute = minute;
            this.render();
        }
    }

    /**
     * Converts Three.js UV coordinates to canvas pixels and checks hover state.
     * @param {{ x: number, y: number } | null} uv
     * @returns {boolean} True if hovering an interactive touchscreen element
     */
    handleHover(uv) {
        if (!uv) {
            if (this.hoveredId !== null) {
                this.hoveredId = null;
                this.render();
            }
            return false;
        }

        const px = uv.x * this.width;
        const py = (1 - uv.y) * this.height;
        const hit = this._findHitbox(px, py);
        const nextId = hit ? hit.id : null;

        if (nextId !== this.hoveredId) {
            this.hoveredId = nextId;
            this.render();
        }

        return Boolean(hit);
    }

    /**
     * Handles pointer clicks mapped onto the 3D screen mesh.
     * @param {{ x: number, y: number }} uv
     * @returns {boolean} True if a screen button was clicked
     */
    handleClick(uv) {
        if (!uv) return false;
        const px = uv.x * this.width;
        const py = (1 - uv.y) * this.height;
        const hit = this._findHitbox(px, py);
        if (hit && typeof hit.onClick === 'function') {
            this.callbacks.onScreenTap?.();
            hit.onClick();
            return true;
        }
        return false;
    }

    _findHitbox(px, py) {
        for (let i = this.hitboxes.length - 1; i >= 0; i--) {
            const box = this.hitboxes[i];
            if (!box.disabled && px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h) {
                return box;
            }
        }
        return null;
    }

    /**
     * Routes physical 3D keypad / keyboard presses to the active screen form.
     * @param {string} key - '0'..'9', 'C', 'E'
     */
    handleKeypadInput(key) {
        if (this.state === SCREEN_STATES.PIN) {
            if (this.pinLocked) return;
            if (/^\d$/.test(key) && this.pinInput.length < 4) {
                this.pinInput += key;
                this.pinError = '';
                this.render();
            } else if (key === 'C') {
                this.pinInput = '';
                this.pinError = '';
                this.render();
            } else if (key === 'E') {
                this._submitPin();
            }
            return;
        }

        if (this.state === SCREEN_STATES.WITHDRAW || this.state === SCREEN_STATES.DEPOSIT) {
            if (/^\d$/.test(key) && this.amountInput.length < 6) {
                if (this.amountInput === '0') this.amountInput = key;
                else this.amountInput += key;
                this.formError = '';
                this.render();
            } else if (key === 'C') {
                this.amountInput = this.amountInput.slice(0, -1);
                this.formError = '';
                this.render();
            } else if (key === 'E') {
                this._submitAmountTransaction();
            }
            return;
        }

        if (this.state === SCREEN_STATES.TRANSFER) {
            if (this.transferFocusField === 'account') {
                if (/^\d$/.test(key) && this.transferCustomAccount.length < 10) {
                    this.transferCustomAccount += key;
                    this.transferRecipientIndex = -1;
                    this.formError = '';
                    this.render();
                } else if (key === 'C') {
                    this.transferCustomAccount = this.transferCustomAccount.slice(0, -1);
                    this.formError = '';
                    this.render();
                } else if (key === 'E') {
                    this.transferFocusField = 'amount';
                    this.render();
                }
            } else {
                if (/^\d$/.test(key) && this.amountInput.length < 6) {
                    this.amountInput += key;
                    this.formError = '';
                    this.render();
                } else if (key === 'C') {
                    this.amountInput = this.amountInput.slice(0, -1);
                    this.formError = '';
                    this.render();
                } else if (key === 'E') {
                    this._submitTransfer();
                }
            }
            return;
        }

        if (this.state === SCREEN_STATES.CHANGE_PIN) {
            const idx = this.changePinStep;
            if (/^\d$/.test(key) && this.changePinValues[idx].length < 4) {
                this.changePinValues[idx] += key;
                this.formError = '';
                if (this.changePinValues[idx].length === 4 && idx < 2) {
                    this.changePinStep += 1;
                }
                this.render();
            } else if (key === 'C') {
                if (this.changePinValues[idx].length > 0) {
                    this.changePinValues[idx] = '';
                } else if (idx > 0) {
                    this.changePinStep -= 1;
                    this.changePinValues[this.changePinStep] = '';
                }
                this.formError = '';
                this.render();
            } else if (key === 'E') {
                if (idx < 2 && this.changePinValues[idx].length === 4) {
                    this.changePinStep += 1;
                    this.render();
                } else {
                    this._submitChangePin();
                }
            }
        }
    }

    _submitPin() {
        if (this.pinInput.length < 4) {
            this.pinError = 'Enter all 4 digits of your PIN.';
            this.render();
            return;
        }
        this.callbacks.onSubmitPin?.(this.pinInput);
    }

    _submitAmountTransaction() {
        const amount = Number(this.amountInput);
        if (!Number.isFinite(amount) || amount <= 0) {
            this.formError = 'Please enter or select a valid amount.';
            this.render();
            return;
        }
        if (this.state === SCREEN_STATES.WITHDRAW) {
            this.callbacks.onWithdraw?.(amount);
        } else if (this.state === SCREEN_STATES.DEPOSIT) {
            this.callbacks.onDeposit?.(amount);
        }
    }

    _submitTransfer() {
        const amount = Number(this.amountInput);
        let acct = '';
        let name = '';
        if (this.transferRecipientIndex >= 0 && QUICK_BENEFICIARIES[this.transferRecipientIndex]) {
            acct = QUICK_BENEFICIARIES[this.transferRecipientIndex].account;
            name = QUICK_BENEFICIARIES[this.transferRecipientIndex].name;
        } else {
            acct = this.transferCustomAccount ? `SB-${this.transferCustomAccount}` : '';
            name = 'External Account';
        }

        if (!acct || acct.length < 6) {
            this.formError = 'Select a beneficiary or enter account digits.';
            this.render();
            return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            this.formError = 'Enter a valid transfer amount.';
            this.render();
            return;
        }
        this.callbacks.onTransfer?.(acct, name, amount);
    }

    _submitChangePin() {
        const [cur, next, conf] = this.changePinValues;
        if (cur.length < 4 || next.length < 4 || conf.length < 4) {
            this.formError = 'Complete all three 4-digit PIN fields.';
            this.render();
            return;
        }
        this.callbacks.onChangePin?.(cur, next, conf);
    }

    // =========================================================================
    // CANVAS RENDERING PRIMITIVES
    // =========================================================================

    render() {
        const ctx = this.ctx;
        this.hitboxes = [];

        // Background gradient (deep Smart Bank blue)
        const bg = ctx.createLinearGradient(0, 0, this.width, this.height);
        bg.addColorStop(0, '#041226');
        bg.addColorStop(0.55, '#071f3f');
        bg.addColorStop(1, '#041630');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, this.width, this.height);

        // Subtle futuristic tech grid
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
        ctx.lineWidth = 1;
        for (let x = 0; x < this.width; x += 48) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.height);
            ctx.stroke();
        }
        for (let y = 0; y < this.height; y += 48) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(this.width, y);
            ctx.stroke();
        }

        this._drawTopBar();

        switch (this.state) {
            case SCREEN_STATES.WELCOME:
                this._drawWelcomeScreen();
                break;
            case SCREEN_STATES.INSERTING:
                this._drawProcessingScreen('READING SMART CHIP...');
                break;
            case SCREEN_STATES.EJECTING:
                this._drawProcessingScreen('EJECTING CARD • PLEASE COLLECT');
                break;
            case SCREEN_STATES.PIN:
                this._drawPinScreen();
                break;
            case SCREEN_STATES.MENU:
                this._drawMainMenu();
                break;
            case SCREEN_STATES.BALANCE:
                this._drawBalanceScreen();
                break;
            case SCREEN_STATES.WITHDRAW:
                this._drawAmountScreen('CASH WITHDRAWAL', [500, 1000, 2000, 5000, 10000], 'WITHDRAW CASH');
                break;
            case SCREEN_STATES.WITHDRAW_COLLECT:
                this._drawWithdrawCollectScreen();
                break;
            case SCREEN_STATES.DEPOSIT:
                this._drawAmountScreen('CASH DEPOSIT', [500, 1000, 2000, 5000, 10000], 'DEPOSIT CASH');
                break;
            case SCREEN_STATES.TRANSFER:
                this._drawTransferScreen();
                break;
            case SCREEN_STATES.MINI_STATEMENT:
                this._drawMiniStatementScreen();
                break;
            case SCREEN_STATES.CHANGE_PIN:
                this._drawChangePinScreen();
                break;
            case SCREEN_STATES.PROCESSING:
                this._drawProcessingScreen(this.processingMessage);
                break;
            case SCREEN_STATES.RESULT:
                this._drawResultScreen();
                break;
        }

        this._drawBottomBar();
        this.texture.needsUpdate = true;
    }

    _drawTopBar() {
        const ctx = this.ctx;
        ctx.fillStyle = 'rgba(4, 15, 34, 0.88)';
        ctx.fillRect(0, 0, this.width, 76);

        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(0, 74, this.width, 2);

        // Logo diamond
        ctx.save();
        ctx.translate(46, 38);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(16, 0);
        ctx.lineTo(0, 16);
        ctx.lineTo(-16, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 26px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('SMART BANK', 78, 46);

        ctx.fillStyle = '#7dd3fc';
        ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
        ctx.fillText('24×7 INTERACTIVE TERMINAL', 258, 45);

        // Live time & ATM ID
        const now = new Date();
        const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        ctx.textAlign = 'right';
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 20px "Consolas", monospace';
        ctx.fillText(timeStr, this.width - 32, 37);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 13px "Consolas", monospace';
        ctx.fillText('ID: SB-ATM-0104', this.width - 32, 59);
        ctx.textAlign = 'left';
    }

    _drawBottomBar() {
        const ctx = this.ctx;
        ctx.fillStyle = 'rgba(4, 14, 30, 0.92)';
        ctx.fillRect(0, this.height - 42, this.width, 42);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect(0, this.height - 42, this.width, 1);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
        ctx.fillText('SMART BANK SECURE ENCRYPTED SESSION • USE TOUCHSCREEN OR PHYSICAL KEYPAD', 30, this.height - 16);
    }

    _drawButton({ id, x, y, w, h, label, sublabel = '', variant = 'primary', onClick, disabled = false }) {
        const ctx = this.ctx;
        const hovered = this.hoveredId === id && !disabled;

        const styles = {
            primary: {
                bg: hovered ? '#0284c7' : '#0a3161',
                border: hovered ? '#7dd3fc' : '#0ea5e9',
                text: '#ffffff'
            },
            accent: {
                bg: hovered ? '#0ea5e9' : '#0284c7',
                border: '#bae6fd',
                text: '#ffffff'
            },
            success: {
                bg: hovered ? '#10b981' : '#047857',
                border: '#6ee7b7',
                text: '#ffffff'
            },
            danger: {
                bg: hovered ? '#e11d48' : '#881337',
                border: '#fda4af',
                text: '#ffffff'
            },
            ghost: {
                bg: hovered ? '#1e293b' : '#0f172a',
                border: hovered ? '#38bdf8' : '#334155',
                text: '#e2e8f0'
            }
        };

        const st = styles[variant] || styles.primary;

        ctx.save();
        if (hovered) {
            ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
            ctx.shadowBlur = 16;
        }
        ctx.fillStyle = st.bg;
        ctx.strokeStyle = st.border;
        ctx.lineWidth = hovered ? 3 : 2;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 12);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = st.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (sublabel) {
            ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
            ctx.fillText(label, x + w / 2, y + h / 2 - 10);
            ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
            ctx.font = '500 13px "Segoe UI", Arial, sans-serif';
            ctx.fillText(sublabel, x + w / 2, y + h / 2 + 14);
        } else {
            ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
            ctx.fillText(label, x + w / 2, y + h / 2);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        this.hitboxes.push({ id, x, y, w, h, onClick, disabled });
    }

    _drawWrappedText(text, cx, startY, maxWidth, lineHeight) {
        const ctx = this.ctx;
        const words = String(text || '').split(/\s+/);
        let line = '';
        let y = startY;

        for (const word of words) {
            const test = line ? `${line} ${word}` : word;
            if (ctx.measureText(test).width > maxWidth && line) {
                ctx.fillText(line, cx, y);
                line = word;
                y += lineHeight;
            } else {
                line = test;
            }
        }
        if (line) ctx.fillText(line, cx, y);
    }

    _drawWelcomeScreen() {
        const ctx = this.ctx;

        // Hero card panel
        ctx.fillStyle = 'rgba(10, 35, 70, 0.72)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(72, 114, this.width - 144, 470, 20);
        ctx.fill();
        ctx.stroke();

        // Badge
        ctx.fillStyle = 'rgba(14, 165, 233, 0.22)';
        ctx.beginPath();
        ctx.roundRect(352, 146, 320, 36, 18);
        ctx.fill();
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 15px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TERMINAL ONLINE • READY FOR SERVICE', this.width / 2, 169);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 44px "Segoe UI", Arial, sans-serif';
        ctx.fillText('WELCOME TO SMART BANK', this.width / 2, 246);

        ctx.fillStyle = '#bae6fd';
        ctx.font = '500 26px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Please insert your ATM card.', this.width / 2, 298);

        // Card slot visual illustration
        ctx.fillStyle = '#041226';
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(362, 342, 300, 74, 14);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#6ee7b7';
        ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
        ctx.fillText('CHIP & PIN  •  CARD READER READY', this.width / 2, 386);

        this._drawButton({
            id: 'btn-insert-card',
            x: 332,
            y: 452,
            w: 360,
            h: 66,
            label: 'INSERT ATM CARD',
            sublabel: 'Or click the 3D card on the right',
            variant: 'accent',
            onClick: () => this.callbacks.onRequestInsertCard?.()
        });

        ctx.textAlign = 'left';
    }

    _drawPinScreen() {
        const ctx = this.ctx;

        ctx.fillStyle = 'rgba(10, 35, 70, 0.72)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(72, 108, this.width - 144, 486, 18);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
        ctx.fillText('ENTER YOUR 4-DIGIT PIN', this.width / 2, 162);

        ctx.fillStyle = '#93c5fd';
        ctx.font = '500 18px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Use the physical 3D keypad below or your keyboard  (Demo PIN: 1234)', this.width / 2, 198);

        // 4 Masked PIN digit boxes
        const boxW = 86;
        const gap = 24;
        const startX = (this.width - (4 * boxW + 3 * gap)) / 2;
        for (let i = 0; i < 4; i++) {
            const bx = startX + i * (boxW + gap);
            const filled = i < this.pinInput.length;
            ctx.fillStyle = filled ? '#0a3161' : '#051428';
            ctx.strokeStyle = filled ? '#38bdf8' : '#334155';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(bx, 232, boxW, 92, 14);
            ctx.fill();
            ctx.stroke();

            if (filled) {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(bx + boxW / 2, 278, 13, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Error or helper message
        if (this.pinError) {
            ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(192, 348, 640, 44, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#fecdd3';
            ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
            ctx.fillText(this.pinError, this.width / 2, 376);
        } else {
            ctx.fillStyle = '#64748b';
            ctx.font = '600 17px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Your PIN is encrypted for your security', this.width / 2, 376);
        }

        // Action buttons
        this._drawButton({
            id: 'btn-pin-clear',
            x: 152,
            y: 422,
            w: 210,
            h: 62,
            label: 'CLEAR (C)',
            variant: 'ghost',
            disabled: this.pinLocked,
            onClick: () => this.handleKeypadInput('C')
        });

        this._drawButton({
            id: 'btn-pin-enter',
            x: 407,
            y: 422,
            w: 230,
            h: 62,
            label: 'ENTER (E)',
            variant: 'success',
            disabled: this.pinLocked,
            onClick: () => this._submitPin()
        });

        this._drawButton({
            id: 'btn-pin-eject',
            x: 682,
            y: 422,
            w: 190,
            h: 62,
            label: 'EJECT CARD',
            variant: 'danger',
            onClick: () => this.callbacks.onLogout?.()
        });

        // Quick demo fill button for convenience
        this._drawButton({
            id: 'btn-pin-demo',
            x: 372,
            y: 508,
            w: 280,
            h: 48,
            label: 'Auto-Fill Demo PIN (1234)',
            variant: 'primary',
            disabled: this.pinLocked,
            onClick: () => {
                this.pinInput = '1234';
                this.pinError = '';
                this.render();
            }
        });

        ctx.textAlign = 'left';
    }

    _drawMainMenu() {
        const ctx = this.ctx;
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
        ctx.fillText('SELECT A BANKING SERVICE', 48, 128);

        ctx.fillStyle = '#93c5fd';
        ctx.font = '600 16px "Segoe UI", Arial, sans-serif';
        ctx.fillText('CARD: 4532 •••• •••• 8914   |   ACCOUNT: SB-1094-7821', 48, 156);

        const items = [
            { id: 'menu-balance', label: 'BALANCE ENQUIRY', sub: 'View available funds', variant: 'primary', action: () => this.callbacks.onMenuSelect?.('BALANCE') },
            { id: 'menu-withdraw', label: 'CASH WITHDRAWAL', sub: 'Dispense currency notes', variant: 'accent', action: () => this.setState(SCREEN_STATES.WITHDRAW) },
            { id: 'menu-deposit', label: 'CASH DEPOSIT', sub: 'Add funds to account', variant: 'primary', action: () => this.setState(SCREEN_STATES.DEPOSIT) },
            { id: 'menu-transfer', label: 'FUND TRANSFER', sub: 'Send to Smart Bank acct', variant: 'primary', action: () => this.setState(SCREEN_STATES.TRANSFER) },
            { id: 'menu-statement', label: 'MINI STATEMENT', sub: 'Recent transactions', variant: 'primary', action: () => this.callbacks.onMenuSelect?.('MINI_STATEMENT') },
            { id: 'menu-pin', label: 'CHANGE PIN', sub: 'Update 4-digit security PIN', variant: 'primary', action: () => this.setState(SCREEN_STATES.CHANGE_PIN) }
        ];

        const colW = 440;
        const rowH = 92;
        const startX = 48;
        const startY = 182;
        const gapX = 48;
        const gapY = 18;

        items.forEach((item, index) => {
            const col = index % 2;
            const row = Math.floor(index / 2);
            this._drawButton({
                id: item.id,
                x: startX + col * (colW + gapX),
                y: startY + row * (rowH + gapY),
                w: colW,
                h: rowH,
                label: item.label,
                sublabel: item.sub,
                variant: item.variant,
                onClick: item.action
            });
        });

        this._drawButton({
            id: 'menu-logout',
            x: 48,
            y: 516,
            w: this.width - 96,
            h: 66,
            label: 'LOGOUT & EJECT CARD',
            variant: 'danger',
            onClick: () => this.callbacks.onLogout?.()
        });
    }

    _drawBalanceScreen() {
        const ctx = this.ctx;
        const data = this.balanceData || {};

        ctx.fillStyle = 'rgba(10, 35, 70, 0.78)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(64, 108, this.width - 128, 360, 18);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
        ctx.fillText('AVAILABLE ACCOUNT BALANCE', this.width / 2, 162);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 58px "Segoe UI", Arial, sans-serif';
        ctx.fillText(formatINR(data.balance ?? 0), this.width / 2, 236);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 20px "Consolas", monospace';
        ctx.fillText(`ACCOUNT: ${data.accountNumber || 'SB-1094-7821'}  •  ${data.accountType || 'SAVINGS'}`, this.width / 2, 296);

        if (data.lastTransaction) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '500 17px "Segoe UI", Arial, sans-serif';
            ctx.fillText(
                `Last Activity: ${data.lastTransaction.type} (${formatINR(data.lastTransaction.amount)})`,
                this.width / 2,
                344
            );
        }

        ctx.fillStyle = '#6ee7b7';
        ctx.font = '600 16px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Daily ATM Withdrawal Limit: ₹25,000.00', this.width / 2, 416);
        ctx.textAlign = 'left';

        this._drawButton({
            id: 'bal-print',
            x: 64,
            y: 498,
            w: 420,
            h: 72,
            label: 'PRINT BALANCE RECEIPT',
            variant: 'accent',
            onClick: () => this.callbacks.onPrintBalanceReceipt?.()
        });

        this._drawButton({
            id: 'bal-back',
            x: 540,
            y: 498,
            w: 420,
            h: 72,
            label: 'BACK TO MAIN MENU',
            variant: 'ghost',
            onClick: () => this.setState(SCREEN_STATES.MENU)
        });
    }

    _drawAmountScreen(title, presets, confirmLabel) {
        const ctx = this.ctx;

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
        ctx.fillText(title, 56, 126);

        ctx.fillStyle = '#93c5fd';
        ctx.font = '500 16px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Select a quick amount or type with the physical 3D keypad (multiples of ₹100)', 56, 156);

        // Live amount display box
        ctx.fillStyle = '#041226';
        ctx.strokeStyle = this.formError ? '#fb7185' : '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(56, 178, this.width - 112, 84, 14);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 16px "Segoe UI", Arial, sans-serif';
        ctx.fillText('AMOUNT (INR)', 82, 208);

        ctx.textAlign = 'right';
        ctx.fillStyle = this.amountInput ? '#ffffff' : '#475569';
        ctx.font = '800 40px "Consolas", monospace';
        const formatted = this.amountInput ? `₹ ${Number(this.amountInput).toLocaleString('en-IN')}` : '₹ 0';
        ctx.fillText(formatted, this.width - 84, 234);
        ctx.textAlign = 'left';

        // Quick preset buttons
        const btnW = 170;
        const gap = 15;
        presets.forEach((amt, idx) => {
            this._drawButton({
                id: `amt-preset-${amt}`,
                x: 56 + idx * (btnW + gap),
                y: 288,
                w: btnW,
                h: 68,
                label: `₹${amt.toLocaleString('en-IN')}`,
                variant: Number(this.amountInput) === amt ? 'accent' : 'primary',
                onClick: () => {
                    this.amountInput = String(amt);
                    this.formError = '';
                    this.render();
                }
            });
        });

        if (this.formError) {
            ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(56, 380, this.width - 112, 46, 10);
            ctx.fill();
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.fillStyle = '#fecdd3';
            ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
            ctx.fillText(this.formError, this.width / 2, 409);
            ctx.textAlign = 'left';
        }

        // Bottom controls
        this._drawButton({
            id: 'amt-clear',
            x: 56,
            y: 492,
            w: 220,
            h: 72,
            label: 'CLEAR (C)',
            variant: 'ghost',
            onClick: () => {
                this.amountInput = '';
                this.formError = '';
                this.render();
            }
        });

        this._drawButton({
            id: 'amt-confirm',
            x: 300,
            y: 492,
            w: 416,
            h: 72,
            label: confirmLabel,
            variant: 'success',
            onClick: () => this._submitAmountTransaction()
        });

        this._drawButton({
            id: 'amt-back',
            x: 740,
            y: 492,
            w: 228,
            h: 72,
            label: 'CANCEL',
            variant: 'danger',
            onClick: () => this.setState(SCREEN_STATES.MENU)
        });
    }

    _drawWithdrawCollectScreen() {
        const ctx = this.ctx;

        ctx.fillStyle = 'rgba(6, 78, 59, 0.35)';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(80, 120, this.width - 160, 350, 18);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#6ee7b7';
        ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
        ctx.fillText('CASH DISPENSED!', this.width / 2, 188);

        ctx.fillStyle = '#ffffff';
        ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
        ctx.fillText(`Amount: ${formatINR(this.resultData.dispensedAmount || 0)}`, this.width / 2, 242);

        ctx.fillStyle = '#bae6fd';
        ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Please collect the currency notes from the dispenser tray below.', this.width / 2, 294);
        ctx.fillText('Click the 3D cash notes or press the button below.', this.width / 2, 326);

        // Downward arrow cue
        ctx.fillStyle = '#34d399';
        ctx.font = '800 42px "Segoe UI", Arial, sans-serif';
        ctx.fillText('▼   ▼   ▼', this.width / 2, 404);
        ctx.textAlign = 'left';

        this._drawButton({
            id: 'btn-collect-cash',
            x: 282,
            y: 500,
            w: 460,
            h: 74,
            label: 'COLLECT CASH',
            variant: 'success',
            onClick: () => this.callbacks.onCollectCash?.()
        });
    }

    _drawTransferScreen() {
        const ctx = this.ctx;

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
        ctx.fillText('FUND TRANSFER', 56, 124);

        ctx.fillStyle = '#93c5fd';
        ctx.font = '500 15px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Choose a saved beneficiary or tap Custom Account and type digits on keypad', 56, 150);

        // Quick beneficiary pills
        QUICK_BENEFICIARIES.forEach((b, idx) => {
            this._drawButton({
                id: `ben-${idx}`,
                x: 56 + idx * 308,
                y: 172,
                w: 294,
                h: 66,
                label: b.name,
                sublabel: b.account,
                variant: this.transferRecipientIndex === idx ? 'accent' : 'primary',
                onClick: () => {
                    this.transferRecipientIndex = idx;
                    this.transferFocusField = 'amount';
                    this.formError = '';
                    this.render();
                }
            });
        });

        // Custom Account input box
        const acctFocused = this.transferFocusField === 'account';
        ctx.fillStyle = '#041226';
        ctx.strokeStyle = acctFocused ? '#38bdf8' : '#334155';
        ctx.lineWidth = acctFocused ? 3 : 2;
        ctx.beginPath();
        ctx.roundRect(56, 260, 444, 84, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 14px "Segoe UI", Arial, sans-serif';
        ctx.fillText('RECIPIENT ACCOUNT (TAP TO EDIT)', 76, 286);

        const acctDisplay = this.transferRecipientIndex >= 0
            ? QUICK_BENEFICIARIES[this.transferRecipientIndex].account
            : `SB-${this.transferCustomAccount || '________'}`;
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 26px "Consolas", monospace';
        ctx.fillText(acctDisplay, 76, 324);

        this.hitboxes.push({
            id: 'field-transfer-acct',
            x: 56,
            y: 260,
            w: 444,
            h: 84,
            onClick: () => {
                this.transferRecipientIndex = -1;
                this.transferFocusField = 'account';
                this.render();
            }
        });

        // Transfer Amount input box
        const amtFocused = this.transferFocusField === 'amount';
        ctx.fillStyle = '#041226';
        ctx.strokeStyle = amtFocused ? '#38bdf8' : '#334155';
        ctx.lineWidth = amtFocused ? 3 : 2;
        ctx.beginPath();
        ctx.roundRect(524, 260, 444, 84, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 14px "Segoe UI", Arial, sans-serif';
        ctx.fillText('TRANSFER AMOUNT (INR)', 544, 286);

        ctx.fillStyle = this.amountInput ? '#ffffff' : '#475569';
        ctx.font = '700 28px "Consolas", monospace';
        ctx.fillText(this.amountInput ? `₹ ${Number(this.amountInput).toLocaleString('en-IN')}` : '₹ 0', 544, 324);

        this.hitboxes.push({
            id: 'field-transfer-amt',
            x: 524,
            y: 260,
            w: 444,
            h: 84,
            onClick: () => {
                this.transferFocusField = 'amount';
                this.render();
            }
        });

        // Quick transfer amounts
        [500, 1000, 2500, 5000].forEach((amt, idx) => {
            this._drawButton({
                id: `tr-amt-${amt}`,
                x: 56 + idx * 232,
                y: 366,
                w: 216,
                h: 54,
                label: `₹${amt.toLocaleString('en-IN')}`,
                variant: Number(this.amountInput) === amt ? 'accent' : 'ghost',
                onClick: () => {
                    this.amountInput = String(amt);
                    this.transferFocusField = 'amount';
                    this.formError = '';
                    this.render();
                }
            });
        });

        if (this.formError) {
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fda4af';
            ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
            ctx.fillText(this.formError, this.width / 2, 460);
            ctx.textAlign = 'left';
        }

        this._drawButton({
            id: 'tr-confirm',
            x: 56,
            y: 496,
            w: 580,
            h: 72,
            label: 'CONFIRM FUND TRANSFER',
            variant: 'success',
            onClick: () => this._submitTransfer()
        });

        this._drawButton({
            id: 'tr-back',
            x: 660,
            y: 496,
            w: 308,
            h: 72,
            label: 'BACK TO MENU',
            variant: 'danger',
            onClick: () => this.setState(SCREEN_STATES.MENU)
        });
    }

    _drawMiniStatementScreen() {
        const ctx = this.ctx;
        const data = this.statementData || { transactions: [], balance: 0 };

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 26px "Segoe UI", Arial, sans-serif';
        ctx.fillText('MINI STATEMENT (RECENT TRANSACTIONS)', 48, 122);

        ctx.fillStyle = '#7dd3fc';
        ctx.textAlign = 'right';
        ctx.font = '700 20px "Consolas", monospace';
        ctx.fillText(`BAL: ${formatINR(data.balance)}`, this.width - 48, 122);
        ctx.textAlign = 'left';

        // Table container
        ctx.fillStyle = 'rgba(4, 18, 38, 0.85)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(48, 142, this.width - 96, 336, 14);
        ctx.fill();
        ctx.stroke();

        // Header row
        ctx.fillStyle = 'rgba(14, 165, 233, 0.2)';
        ctx.fillRect(48, 142, this.width - 96, 44);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 15px "Consolas", monospace';
        ctx.fillText('DATE', 70, 170);
        ctx.fillText('DESCRIPTION', 210, 170);
        ctx.fillText('TYPE', 520, 170);
        ctx.textAlign = 'right';
        ctx.fillText('AMOUNT', 790, 170);
        ctx.fillText('BALANCE', this.width - 70, 170);
        ctx.textAlign = 'left';

        const rows = (data.transactions || []).slice(0, 5);
        rows.forEach((txn, idx) => {
            const ry = 222 + idx * 52;
            if (idx > 0) {
                ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
                ctx.fillRect(66, ry - 30, this.width - 132, 1);
            }

            const dateStr = new Date(txn.timestamp).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short'
            });

            ctx.fillStyle = '#cbd5e1';
            ctx.font = '600 16px "Consolas", monospace';
            ctx.fillText(dateStr, 70, ry);

            ctx.fillStyle = '#ffffff';
            ctx.font = '600 16px "Segoe UI", Arial, sans-serif';
            ctx.fillText(txn.type, 210, ry);

            ctx.fillStyle = txn.direction === 'CR' ? '#34d399' : '#fbbf24';
            ctx.font = '700 16px "Consolas", monospace';
            ctx.fillText(txn.direction, 520, ry);

            ctx.textAlign = 'right';
            ctx.fillStyle = txn.direction === 'CR' ? '#6ee7b7' : '#fde68a';
            ctx.fillText(
                `${txn.direction === 'CR' ? '+' : '-'}${Number(txn.amount).toLocaleString('en-IN')}`,
                790,
                ry
            );
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(Number(txn.balanceAfter).toLocaleString('en-IN'), this.width - 70, ry);
            ctx.textAlign = 'left';
        });

        this._drawButton({
            id: 'stmt-print',
            x: 48,
            y: 500,
            w: 440,
            h: 70,
            label: 'PRINT STATEMENT SLIP',
            variant: 'accent',
            onClick: () => this.callbacks.onPrintBalanceReceipt?.('MINI STATEMENT')
        });

        this._drawButton({
            id: 'stmt-back',
            x: 536,
            y: 500,
            w: 440,
            h: 70,
            label: 'BACK TO MAIN MENU',
            variant: 'ghost',
            onClick: () => this.setState(SCREEN_STATES.MENU)
        });
    }

    _drawChangePinScreen() {
        const ctx = this.ctx;

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
        ctx.fillText('CHANGE ATM PIN', 56, 126);

        ctx.fillStyle = '#93c5fd';
        ctx.font = '500 16px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Tap any field and enter 4 digits using the physical 3D keypad', 56, 154);

        const labels = ['CURRENT PIN', 'NEW 4-DIGIT PIN', 'CONFIRM NEW PIN'];
        labels.forEach((lbl, idx) => {
            const x = 56 + idx * 314;
            const y = 192;
            const active = this.changePinStep === idx;
            const val = this.changePinValues[idx];

            ctx.fillStyle = active ? '#0a3161' : '#041226';
            ctx.strokeStyle = active ? '#38bdf8' : '#334155';
            ctx.lineWidth = active ? 3 : 2;
            ctx.beginPath();
            ctx.roundRect(x, y, 286, 146, 14);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#7dd3fc';
            ctx.font = '700 15px "Segoe UI", Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(lbl, x + 143, y + 36);

            ctx.fillStyle = '#ffffff';
            ctx.font = '800 36px "Consolas", monospace';
            const masked = val.split('').map(() => '●').join(' ') || '_ _ _ _';
            ctx.fillText(masked, x + 143, y + 98);
            ctx.textAlign = 'left';

            this.hitboxes.push({
                id: `cpin-box-${idx}`,
                x,
                y,
                w: 286,
                h: 146,
                onClick: () => {
                    this.changePinStep = idx;
                    this.render();
                }
            });
        });

        if (this.formError) {
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fda4af';
            ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
            ctx.fillText(this.formError, this.width / 2, 396);
            ctx.textAlign = 'left';
        }

        this._drawButton({
            id: 'cpin-clear',
            x: 56,
            y: 492,
            w: 220,
            h: 72,
            label: 'CLEAR (C)',
            variant: 'ghost',
            onClick: () => this.handleKeypadInput('C')
        });

        this._drawButton({
            id: 'cpin-submit',
            x: 300,
            y: 492,
            w: 416,
            h: 72,
            label: 'UPDATE PIN',
            variant: 'success',
            onClick: () => this._submitChangePin()
        });

        this._drawButton({
            id: 'cpin-back',
            x: 740,
            y: 492,
            w: 228,
            h: 72,
            label: 'CANCEL',
            variant: 'danger',
            onClick: () => this.setState(SCREEN_STATES.MENU)
        });
    }

    _drawProcessingScreen(message) {
        const ctx = this.ctx;
        const cx = this.width / 2;
        const cy = 310;

        // Track ring
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, 56, 0, Math.PI * 2);
        ctx.stroke();

        // Spinning arc
        ctx.strokeStyle = '#38bdf8';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, 56, this.spinnerAngle, this.spinnerAngle + Math.PI * 1.25);
        ctx.stroke();
        ctx.lineCap = 'butt';

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
        ctx.fillText(message, cx, 434);

        ctx.fillStyle = '#93c5fd';
        ctx.font = '500 17px "Segoe UI", Arial, sans-serif';
        ctx.fillText('Please wait — do not remove your card', cx, 474);
        ctx.textAlign = 'left';
    }

    _drawResultScreen() {
        const ctx = this.ctx;
        const res = this.resultData;
        const ok = res.success !== false;

        ctx.fillStyle = ok ? 'rgba(6, 78, 59, 0.34)' : 'rgba(136, 19, 55, 0.34)';
        ctx.strokeStyle = ok ? '#34d399' : '#fb7185';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(72, 112, this.width - 144, 344, 18);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = ok ? '#6ee7b7' : '#fda4af';
        ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
        ctx.fillText(res.title || (ok ? 'TRANSACTION SUCCESSFUL' : 'TRANSACTION DECLINED'), this.width / 2, 188);

        ctx.fillStyle = '#ffffff';
        ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
        this._drawWrappedText(res.message || '', this.width / 2, 248, 760, 30);

        if (res.balance != null) {
            ctx.fillStyle = '#bae6fd';
            ctx.font = '700 24px "Consolas", monospace';
            ctx.fillText(`UPDATED BALANCE: ${formatINR(res.balance)}`, this.width / 2, 316);
        }

        if (res.hasReceipt) {
            ctx.fillStyle = '#6ee7b7';
            ctx.font = '600 17px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Your paper receipt is ready in the printer slot (click 3D receipt to inspect)', this.width / 2, 384);
        }
        ctx.textAlign = 'left';

        this._drawButton({
            id: 'res-menu',
            x: 72,
            y: 496,
            w: 420,
            h: 74,
            label: 'ANOTHER TRANSACTION',
            variant: 'accent',
            onClick: () => this.setState(SCREEN_STATES.MENU)
        });

        this._drawButton({
            id: 'res-logout',
            x: 532,
            y: 496,
            w: 420,
            h: 74,
            label: 'LOGOUT & EJECT CARD',
            variant: 'danger',
            onClick: () => this.callbacks.onLogout?.()
        });
    }
}
