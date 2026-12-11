/**
 * main.js
 * Entry point for the 3D ATM Simulator.
 * Initializes WebGLRenderer, scene graph, camera controls, raycasted 3D interactions,
 * Web Audio tactile feedback, banking state machine, and minimal HUD bindings.
 */

import * as THREE from 'three';
import { AtmCameraController } from './camera.js';
import { AtmModel } from './atm-model.js';
import { AtmScreen, SCREEN_STATES } from './screen.js';
import { AtmAnimations } from './animations.js';
import { TransactionService, formatINR } from './transactions.js';

class SoundFeedback {
    constructor() {
        this.enabled = true;
        this.ctx = null;
    }

    _ensureContext() {
        if (!this.enabled) return null;
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    playTone(freq = 880, duration = 0.06, type = 'sine', volume = 0.05) {
        const ctx = this._ensureContext();
        if (!ctx) return;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        gain.gain.setValueAtTime(volume, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
    }

    beepKey() {
        this.playTone(1040, 0.05, 'triangle', 0.045);
    }

    beepTap() {
        this.playTone(760, 0.04, 'sine', 0.035);
    }

    beepSuccess() {
        this.playTone(660, 0.09, 'sine', 0.05);
        setTimeout(() => this.playTone(990, 0.14, 'sine', 0.055), 85);
    }

    beepError() {
        this.playTone(260, 0.14, 'sawtooth', 0.04);
        setTimeout(() => this.playTone(210, 0.16, 'sawtooth', 0.04), 120);
    }

    beepDispense() {
        this.playTone(520, 0.08, 'triangle', 0.04);
        setTimeout(() => this.playTone(780, 0.09, 'triangle', 0.04), 110);
        setTimeout(() => this.playTone(1040, 0.14, 'sine', 0.045), 220);
    }
}

class AtmSimulatorApp {
    constructor() {
        this.container = document.getElementById('atm-viewport');
        this.statusBadge = document.getElementById('atm-status-badge');
        this.statusText = document.getElementById('atm-status-text');
        this.primaryActionBtn = document.getElementById('primary-action-btn');
        this.soundToggleBtn = document.getElementById('sound-toggle-btn');
        this.toastEl = document.getElementById('toast-banner');

        this.receiptModal = document.getElementById('receipt-modal');
        this.receiptPreviewCanvas = document.getElementById('receipt-preview-canvas');

        this.sound = new SoundFeedback();
        this.txService = new TransactionService();

        this.session = {
            cardInserted: false,
            cardBusy: false,
            authenticated: false,
            busy: false,
            cashReady: false,
            receiptReady: false
        };

        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this.pointerDownPos = { x: 0, y: 0 };
        this.toastTimer = null;

        this._initRendererAndScene();
        this._bindEvents();
        this._updateHud();
        this._startRenderLoop();
        this._hideLoader();
    }

    _initRendererAndScene() {
        this.scene = new THREE.Scene();

        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.06;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.container.appendChild(this.renderer.domElement);

        this.cameraCtrl = new AtmCameraController(this.container, this.renderer.domElement);

        this.screen = new AtmScreen({
            onScreenTap: () => this.sound.beepTap(),
            onRequestInsertCard: () => this.insertCardFlow(),
            onSubmitPin: (pin) => this.handlePinSubmit(pin),
            onMenuSelect: (action) => this.handleMenuAction(action),
            onWithdraw: (amount) => this.handleWithdraw(amount),
            onCollectCash: () => this.collectCashFlow(),
            onDeposit: (amount) => this.handleDeposit(amount),
            onTransfer: (acct, name, amount) => this.handleTransfer(acct, name, amount),
            onChangePin: (cur, next, conf) => this.handleChangePin(cur, next, conf),
            onPrintBalanceReceipt: (label) => this.handlePrintSlip(label),
            onLogout: () => this.logoutFlow()
        });

        this.model = new AtmModel(this.scene, this.renderer, this.screen.texture);
        this.animations = new AtmAnimations(this.model.parts);

        // Wire physical 3D keypad to animations + screen
        this.model.keypad.animations = this.animations;
        this.model.keypad.onKeyInput = (key) => {
            this.sound.beepKey();
            this.screen.handleKeypadInput(key);
        };
    }

    _bindEvents() {
        const canvas = this.renderer.domElement;

        window.addEventListener('resize', () => {
            const w = Math.max(this.container.clientWidth, 1);
            const h = Math.max(this.container.clientHeight, 1);
            this.cameraCtrl.resize();
            this.renderer.setSize(w, h);
        });

        canvas.addEventListener('pointerdown', (e) => {
            this.pointerDownPos = { x: e.clientX, y: e.clientY };
        });

        canvas.addEventListener('pointermove', (e) => {
            this._handlePointerHover(e);
        });

        canvas.addEventListener('pointerup', (e) => {
            const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
            if (dist < 6) {
                this._handlePointerClick(e);
            }
        });

        // Physical keyboard support for PIN & amounts
        window.addEventListener('keydown', (e) => {
            if (this.receiptModal && !this.receiptModal.classList.contains('hidden')) {
                if (e.key === 'Escape') this._closeReceiptModal();
                return;
            }
            if (/^[0-9]$/.test(e.key)) {
                this.model.keypad.triggerKey(e.key);
            } else if (e.key === 'Enter') {
                this.model.keypad.triggerKey('E');
            } else if (e.key === 'Backspace' || e.key === 'Escape' || e.key.toLowerCase() === 'c') {
                this.model.keypad.triggerKey('C');
            }
        });

        // Camera preset buttons
        document.querySelectorAll('[data-camera-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const preset = btn.getAttribute('data-camera-preset');
                this.cameraCtrl.focusPreset(preset);
                document.querySelectorAll('[data-camera-preset]').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        // Contextual primary action button
        this.primaryActionBtn?.addEventListener('click', () => {
            if (!this.session.cardInserted && !this.session.cardBusy) {
                this.insertCardFlow();
            } else if (this.session.cashReady) {
                this.collectCashFlow();
            } else if (this.session.receiptReady) {
                this._openReceiptModal();
            } else if (this.session.cardInserted && !this.session.busy) {
                this.logoutFlow();
            }
        });

        // Sound toggle
        this.soundToggleBtn?.addEventListener('click', () => {
            this.sound.enabled = !this.sound.enabled;
            this.soundToggleBtn.textContent = this.sound.enabled ? 'Sound: ON' : 'Sound: OFF';
            this.soundToggleBtn.classList.toggle('muted', !this.sound.enabled);
        });

        // Receipt modal buttons
        document.getElementById('close-receipt-btn')?.addEventListener('click', () => this._closeReceiptModal());
        document.getElementById('collect-receipt-btn')?.addEventListener('click', async () => {
            this._closeReceiptModal();
            await this.collectReceiptFlow();
        });
    }

    _updatePointerCoords(e) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }

    _getInteractables() {
        const list = [
            this.model.parts.screenMesh,
            ...this.model.keypad.buttons,
            this.model.parts.cardGroup
        ];
        if (this.model.parts.cashStackGroup?.visible) {
            list.push(this.model.parts.cashStackGroup);
        }
        if (this.model.parts.receiptMesh?.visible) {
            list.push(this.model.parts.receiptMesh);
        }
        return list.filter(Boolean);
    }

    _handlePointerHover(e) {
        this._updatePointerCoords(e);
        this.raycaster.setFromCamera(this.pointer, this.cameraCtrl.camera);
        const hits = this.raycaster.intersectObjects(this._getInteractables(), true);

        let hoveringScreenButton = false;
        let hoveringInteractiveObj = false;

        if (hits.length > 0) {
            const hit = hits[0];
            const type = hit.object.userData?.interactiveType;

            if (type === 'screen') {
                hoveringScreenButton = this.screen.handleHover(hit.uv);
            } else {
                this.screen.handleHover(null);
                if (
                    type === 'keypad' ||
                    (type === 'card' && !this.session.cardInserted && !this.session.cardBusy) ||
                    (type === 'cash' && this.session.cashReady) ||
                    (type === 'receipt' && this.session.receiptReady)
                ) {
                    hoveringInteractiveObj = true;
                }
            }
        } else {
            this.screen.handleHover(null);
        }

        this.renderer.domElement.style.cursor = (hoveringScreenButton || hoveringInteractiveObj) ? 'pointer' : 'grab';
    }

    _handlePointerClick(e) {
        this._updatePointerCoords(e);
        this.raycaster.setFromCamera(this.pointer, this.cameraCtrl.camera);
        const hits = this.raycaster.intersectObjects(this._getInteractables(), true);
        if (hits.length === 0) return;

        const hit = hits[0];
        const type = hit.object.userData?.interactiveType;

        if (type === 'screen') {
            this.screen.handleClick(hit.uv);
        } else if (type === 'keypad') {
            const key = hit.object.userData.key;
            if (key) this.model.keypad.triggerKey(key);
        } else if (type === 'card' || type === 'card-slot') {
            if (!this.session.cardInserted && !this.session.cardBusy) {
                this.insertCardFlow();
            }
        } else if (type === 'cash') {
            if (this.session.cashReady) {
                this.collectCashFlow();
            }
        } else if (type === 'receipt') {
            if (this.session.receiptReady) {
                this._openReceiptModal();
            }
        }
    }

    // =========================================================================
    // BANKING & 3D MECHANICAL WORKFLOWS
    // =========================================================================

    async insertCardFlow() {
        if (this.session.cardInserted || this.session.cardBusy) return;

        this.session.cardBusy = true;
        this.session.busy = true;
        this.screen.setState(SCREEN_STATES.INSERTING);
        this._updateHud('INSERTING CARD...', 'busy');
        this.sound.beepTap();

        // Focus smoothly toward screen/keypad for comfortable interaction
        this.cameraCtrl.focusPreset('front', 0.9);
        await this.animations.animateCardInsert();

        this.session.cardBusy = false;
        this.session.cardInserted = true;
        this.session.busy = false;
        this.txService.resetPinAttempts();

        this.sound.beepSuccess();
        this.screen.setState(SCREEN_STATES.PIN);
        this._updateHud('ENTER PIN (DEMO: 1234)', 'active');
        this.showToast('Card read successfully. Enter Demo PIN: 1234', 'info');
    }

    async handlePinSubmit(pin) {
        if (this.session.busy) return;
        this.session.busy = true;
        this.screen.setState(SCREEN_STATES.PROCESSING, { message: 'VERIFYING PIN...' });
        this._updateHud('VERIFYING PIN...', 'busy');

        const res = await this.txService.authenticatePin(pin);
        this.session.busy = false;

        if (res.success) {
            this.session.authenticated = true;
            this.sound.beepSuccess();
            this.screen.setState(SCREEN_STATES.MENU);
            this._updateHud('SESSION ACTIVE', 'online');
            this.showToast('Authentication successful. Select a service.', 'success');
        } else {
            this.sound.beepError();
            this.screen.setState(SCREEN_STATES.PIN, {
                error: res.message,
                locked: res.locked
            });
            this._updateHud(res.locked ? 'CARD LOCKED' : 'PIN ERROR', 'error');
            this.showToast(res.message, 'error');
        }
    }

    async handleMenuAction(action) {
        if (this.session.busy) return;

        if (action === 'BALANCE') {
            this.session.busy = true;
            this.screen.setState(SCREEN_STATES.PROCESSING, { message: 'FETCHING ACCOUNT BALANCE...' });
            const bal = await this.txService.getBalance();
            this.session.busy = false;
            this.screen.setState(SCREEN_STATES.BALANCE, bal);
        } else if (action === 'MINI_STATEMENT') {
            this.session.busy = true;
            this.screen.setState(SCREEN_STATES.PROCESSING, { message: 'LOADING MINI STATEMENT...' });
            const stmt = await this.txService.getMiniStatement();
            this.session.busy = false;
            this.screen.setState(SCREEN_STATES.MINI_STATEMENT, stmt);
        }
    }

    async handleWithdraw(amount) {
        if (this.session.busy) return;
        this.session.busy = true;
        this.screen.setState(SCREEN_STATES.PROCESSING, { message: `PROCESSING ${formatINR(amount)} WITHDRAWAL...` });
        this._updateHud('PROCESSING WITHDRAWAL', 'busy');

        const res = await this.txService.withdraw(amount);

        if (!res.success) {
            this.session.busy = false;
            this.sound.beepError();
            this.screen.setState(SCREEN_STATES.WITHDRAW);
            this.screen.formError = res.message;
            this.screen.render();
            this._updateHud('SESSION ACTIVE', 'online');
            this.showToast(res.message, 'error');
            return;
        }

        // Update 3D currency note stack denominations and receipt texture
        this.model.updateCashNotes(res.denominationBreakdown);
        this.model.updateReceipt(res.receipt);
        this.pendingWithdrawResult = res;

        // Smoothly glide camera down slightly so user sees cash dispenser + screen
        this.cameraCtrl.focusPreset('overview', 0.85);
        this.sound.beepDispense();
        await this.animations.animateCashDispense();

        this.session.busy = false;
        this.session.cashReady = true;
        this.screen.setState(SCREEN_STATES.WITHDRAW_COLLECT, {
            dispensedAmount: amount
        });
        this._updateHud('COLLECT YOUR CASH', 'action');
        this.showToast(`Dispensed ${formatINR(amount)}. Click the 3D cash notes or "Collect Cash".`, 'success');
    }

    async collectCashFlow() {
        if (!this.session.cashReady || this.session.busy) return;
        this.session.busy = true;
        this.session.cashReady = false;
        this.sound.beepTap();

        await this.animations.animateCashCollect();

        // Print transaction receipt automatically
        await this._printReceiptFromService();

        const res = this.pendingWithdrawResult;
        this.session.busy = false;
        this.sound.beepSuccess();

        this.screen.setState(SCREEN_STATES.RESULT, {
            success: true,
            title: 'WITHDRAWAL SUCCESSFUL',
            message: `Cash collected successfully. Thank you for banking with Smart Bank.`,
            balance: res?.balance,
            hasReceipt: true
        });
        this._updateHud('TRANSACTION COMPLETE', 'online');
        this.showToast('Cash collected! Thermal receipt printed.', 'success');
    }

    async handleDeposit(amount) {
        if (this.session.busy) return;
        this.session.busy = true;
        this.screen.setState(SCREEN_STATES.PROCESSING, { message: `VERIFYING ${formatINR(amount)} DEPOSIT...` });
        this._updateHud('DEPOSITING CASH...', 'busy');

        this.model.updateCashNotes([{ denomination: 500, count: 4 }]);
        await this.animations.animateCashDeposit();

        const res = await this.txService.deposit(amount);
        if (!res.success) {
            this.session.busy = false;
            this.sound.beepError();
            this.screen.setState(SCREEN_STATES.DEPOSIT);
            this.screen.formError = res.message;
            this.screen.render();
            this._updateHud('SESSION ACTIVE', 'online');
            this.showToast(res.message, 'error');
            return;
        }

        this.model.updateReceipt(res.receipt);
        await this._printReceiptFromService();

        this.session.busy = false;
        this.sound.beepSuccess();
        this.screen.setState(SCREEN_STATES.RESULT, {
            success: true,
            title: 'DEPOSIT SUCCESSFUL',
            message: res.message,
            balance: res.balance,
            hasReceipt: true
        });
        this._updateHud('DEPOSIT COMPLETE', 'online');
        this.showToast(res.message, 'success');
    }

    async handleTransfer(recipientAccount, recipientName, amount) {
        if (this.session.busy) return;
        this.session.busy = true;
        this.screen.setState(SCREEN_STATES.PROCESSING, { message: 'PROCESSING FUND TRANSFER...' });
        this._updateHud('TRANSFERRING FUNDS...', 'busy');

        const res = await this.txService.transfer(recipientAccount, recipientName, amount);
        if (!res.success) {
            this.session.busy = false;
            this.sound.beepError();
            this.screen.setState(SCREEN_STATES.TRANSFER);
            this.screen.formError = res.message;
            this.screen.render();
            this._updateHud('SESSION ACTIVE', 'online');
            this.showToast(res.message, 'error');
            return;
        }

        this.model.updateReceipt(res.receipt);
        await this._printReceiptFromService();

        this.session.busy = false;
        this.sound.beepSuccess();
        this.screen.setState(SCREEN_STATES.RESULT, {
            success: true,
            title: 'TRANSFER SUCCESSFUL',
            message: res.message,
            balance: res.balance,
            hasReceipt: true
        });
        this._updateHud('TRANSFER COMPLETE', 'online');
        this.showToast(res.message, 'success');
    }

    async handleChangePin(cur, next, conf) {
        if (this.session.busy) return;
        this.session.busy = true;
        this.screen.setState(SCREEN_STATES.PROCESSING, { message: 'UPDATING SECURITY PIN...' });

        const res = await this.txService.changePin(cur, next, conf);
        if (!res.success) {
            this.session.busy = false;
            this.sound.beepError();
            this.screen.setState(SCREEN_STATES.CHANGE_PIN);
            this.screen.formError = res.message;
            this.screen.render();
            this.showToast(res.message, 'error');
            return;
        }

        this.model.updateReceipt(res.receipt);
        await this._printReceiptFromService();

        this.session.busy = false;
        this.sound.beepSuccess();
        this.screen.setState(SCREEN_STATES.RESULT, {
            success: true,
            title: 'PIN UPDATED',
            message: res.message,
            balance: null,
            hasReceipt: true
        });
        this.showToast('ATM PIN changed successfully for this session.', 'success');
    }

    async handlePrintSlip(label = 'BALANCE ENQUIRY') {
        if (this.session.busy) return;
        this.session.busy = true;
        const receipt = this.txService.createBalanceReceipt();
        receipt.type = label;
        this.model.updateReceipt(receipt);
        await this._printReceiptFromService();
        this.session.busy = false;
        this.sound.beepSuccess();
        this.showToast('Receipt printed! Click the 3D receipt on the left slot to view.', 'info');
        this._updateHud();
    }

    async _printReceiptFromService() {
        if (this.session.receiptReady) {
            await this.animations.animateReceiptCollect();
        }
        await this.animations.animateReceiptPrint();
        this.session.receiptReady = true;
        this._updateHud();
    }

    async collectReceiptFlow() {
        if (!this.session.receiptReady) return;
        this.sound.beepTap();
        await this.animations.animateReceiptCollect();
        this.session.receiptReady = false;
        this._updateHud();
        this.showToast('Receipt collected.', 'info');
    }

    async logoutFlow() {
        if (this.session.cardBusy || !this.session.cardInserted) return;

        // If cash is still in tray, remind user first
        if (this.session.cashReady) {
            this.showToast('Please collect your dispensed cash before logging out.', 'error');
            this.sound.beepError();
            return;
        }

        this.session.cardBusy = true;
        this.session.busy = true;
        this.session.authenticated = false;
        this.screen.setState(SCREEN_STATES.EJECTING);
        this._updateHud('EJECTING CARD...', 'busy');
        this.sound.beepTap();

        if (this.session.receiptReady) {
            await this.animations.animateReceiptCollect();
            this.session.receiptReady = false;
        }

        await this.animations.animateCardEject();

        this.session.cardBusy = false;
        this.session.cardInserted = false;
        this.session.busy = false;
        this.txService.resetPinAttempts();

        this.sound.beepSuccess();
        this.screen.setState(SCREEN_STATES.WELCOME);
        this._updateHud('READY FOR CARD', 'ready');
        this.showToast('Card ejected safely. Thank you for using Smart Bank.', 'success');
    }

    // =========================================================================
    // HUD & MODAL HELPERS
    // =========================================================================

    _updateHud(label, mode) {
        if (label && this.statusText) {
            this.statusText.textContent = label;
        }
        if (mode && this.statusBadge) {
            this.statusBadge.dataset.state = mode;
        }

        if (this.primaryActionBtn) {
            if (!this.session.cardInserted) {
                this.primaryActionBtn.textContent = 'Insert ATM Card';
                this.primaryActionBtn.dataset.mode = 'insert';
            } else if (this.session.cashReady) {
                this.primaryActionBtn.textContent = 'Collect Cash';
                this.primaryActionBtn.dataset.mode = 'collect';
            } else if (this.session.receiptReady) {
                this.primaryActionBtn.textContent = 'View Receipt';
                this.primaryActionBtn.dataset.mode = 'receipt';
            } else {
                this.primaryActionBtn.textContent = 'Eject Card';
                this.primaryActionBtn.dataset.mode = 'eject';
            }
        }
    }

    _openReceiptModal() {
        if (!this.receiptModal || !this.receiptPreviewCanvas) return;
        const ctx = this.receiptPreviewCanvas.getContext('2d');
        ctx.clearRect(0, 0, this.receiptPreviewCanvas.width, this.receiptPreviewCanvas.height);
        ctx.drawImage(
            this.model.receiptCanvas,
            0,
            0,
            this.receiptPreviewCanvas.width,
            this.receiptPreviewCanvas.height
        );
        this.receiptModal.classList.remove('hidden');
    }

    _closeReceiptModal() {
        this.receiptModal?.classList.add('hidden');
    }

    showToast(message, type = 'info') {
        if (!this.toastEl) return;
        this.toastEl.textContent = message;
        this.toastEl.dataset.type = type;
        this.toastEl.classList.add('visible');

        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            this.toastEl.classList.remove('visible');
        }, 4200);
    }

    _hideLoader() {
        const loader = document.getElementById('loading-overlay');
        if (!loader) return;
        setTimeout(() => {
            loader.classList.add('fade-out');
            setTimeout(() => loader.remove(), 500);
        }, 450);
    }

    _startRenderLoop() {
        const clock = new THREE.Clock();
        const animate = () => {
            requestAnimationFrame(animate);
            const dt = Math.min(clock.getDelta(), 0.1);
            const elapsed = clock.elapsedTime;

            this.cameraCtrl.update();
            this.screen.tick(dt);
            this.animations.updateAmbient(elapsed, this.session);
            this.renderer.render(this.scene, this.cameraCtrl.camera);
        };
        animate();
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.atmApp = new AtmSimulatorApp();
});
