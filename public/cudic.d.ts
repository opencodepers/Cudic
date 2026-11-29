/* file: public/cudic.d.ts
 * what: TypeScript declarations for Cudic's in-game runtime globals —
 *   CudicSave (account-bound saves), CudicMulti (multiplayer rooms) and
 *   CudicPerf (quality preset, pixel ratio and measured frame rate).
 * invariants: every signature here mirrors public/cudic-save.js,
 *   public/cudic-multi.js and public/cudic-perf.js; change them together, or an
 *   editor will suggest a call that dies at runtime. Nothing here is loaded by
 *   a page — it is types.
 * see: public/docs.html#npm, AGENTS.md 8 */

/** Options for the one-time import of a pre-CudicSave localStorage payload. */
export interface CudicSaveOptions {
    /** Old localStorage key to read once, if no Cudic save exists yet. */
    legacyKey?: string;
    /** Turn the legacy payload into the object shape this game saves now. */
    legacyMap?: (raw: unknown) => Record<string, unknown>;
}

export interface CudicPeer {
    id: string;
    name: string;
}

export interface CudicMessage {
    /** Peer id of the sender. */
    from: string;
    /** Whatever that peer passed to send(). */
    data: unknown;
}

/** A room handle from CudicMulti.join(). */
export interface CudicNet {
    /** This player's peer id, known once 'open' fires. */
    id: string | null;
    /** Everyone in the room, including you. */
    peers: CudicPeer[];
    on(event: 'open' | 'close', fn: () => void): CudicNet;
    on(event: 'error', fn: (text: string) => void): CudicNet;
    on(event: 'peers', fn: (peers: CudicPeer[]) => void): CudicNet;
    on(event: 'msg', fn: (message: CudicMessage) => void): CudicNet;
    on(event: string, fn: (arg: never) => void): CudicNet;
    /** Any JSON value. Sends before 'open' are queued, not dropped. */
    send(data: unknown): CudicNet;
    /** Leave the room; no further events fire. */
    leave(): CudicNet;
}

export type CudicQuality = 'high' | 'balanced' | 'low';

/** The three pixel ratios the current device resolves to, one per preset. */
export interface CudicPerfRatios {
    high: number;
    balanced: number;
    low: number;
}

/** One second of measured frames, handed to a 'sample' listener. */
export interface CudicPerfSample {
    fps: number;
    /** 1% low over the last ~2 s of frames. */
    low: number;
    quality: CudicQuality;
    ratio: number;
}

export interface CudicPerfSize {
    /** Backing-store width in device pixels. */
    width: number;
    /** Backing-store height in device pixels. */
    height: number;
    /** Width ÷ CSS width. */
    ratio: number;
}

export interface CudicScoreRow {
    /** Player name at the time of the run. */
    name: string;
    score: number;
    /** ISO timestamp of the run. */
    at: string | null;
}

export interface CudicScoreResult {
    /** The write was accepted. A worse run is still ok, with `kept: false`. */
    ok: boolean;
    /** The score now on the board for this player. */
    best?: number;
    /** This run replaced their previous best. */
    kept?: boolean;
    /** Signed out, or nothing to record against. Show a sign-in hint, not an error. */
    guest?: boolean;
    error?: 'bad-score' | 'signed-out' | 'unverified' | 'seat' | 'no-parent' | null;
}

export interface CudicAchResult {
    ok: boolean;
    /** True only the first time this player earns this code in this game. */
    first?: boolean;
    at?: string | null;
    guest?: boolean;
    error?: 'bad-code' | 'signed-out' | 'unverified' | 'seat' | 'no-parent' | null;
}

export interface CudicTouchButton {
    /** A key name: 'Space', 'z', 'ArrowUp', 'Enter'… */
    key: string;
    /** Face text on the button. Defaults to the key's name. */
    label?: string;
}

export interface CudicTouchOptions {
    /** The 3x3 D-pad. On unless `joystick` is set. */
    dpad?: boolean;
    /** Which keys the pad sends. Default 'arrows'. */
    keys?: 'arrows' | 'wasd';
    /** Swap the D-pad for a drag-anywhere stick with 8 directions. */
    joystick?: boolean;
    buttons?: CudicTouchButton[];
}

export interface CudicPadButton {
    pressed: boolean;
    value: number;
}

export interface CudicPadSnapshot {
    index: number;
    id: string;
    connected: boolean;
    mapping: string;
    axes: number[];
    buttons: CudicPadButton[];
}

export type CudicPadEvent = 'connect' | 'disconnect' | 'buttondown' | 'buttonup' | 'axischanged';

export interface CudicPadEventPayload {
    /** The pad as it looked at the moment of the event. */
    pad: CudicPadSnapshot | null;
    index: number;
    /** Button index, for buttondown/buttonup. */
    button?: number;
    value?: number;
    /** Axis index, for axischanged. */
    axis?: number;
}

declare global {
    /**
     * Account-bound saves. Guests persist nothing; the player page mediates the
     * cloud write, so game code never sees the login token.
     */
    const CudicSave: {
        /** Current save, or null for a guest / first visit. */
        load<T extends Record<string, unknown> = Record<string, unknown>>(
            options?: CudicSaveOptions
        ): Promise<T | null>;
        /** Debounced cloud write when signed in, local mirror otherwise. */
        save(data: Record<string, unknown>): void;
        /** Reset the save everywhere this account plays. */
        clear(): void;
    };

    /** Multiplayer rooms, relayed by the game page. */
    const CudicMulti: {
        /** Join a room; the code is optional and defaults to 'main'. */
        join(room?: string): CudicNet;
        readonly version: number;
    };

    /**
     * Frame budget for the current device: a starting preset, the ratio to
     * render at, and the measured frame rate. Steps down on its own when the
     * frame rate collapses; never steps back up.
     */
    const CudicPerf: {
        /** Preset the game should draw at right now. */
        readonly quality: CudicQuality;
        /** Pixel ratio to render at: device ratio × preset scale, capped. */
        readonly ratio: number;
        /** Frames per second over the last second; 0 before the first window. */
        readonly fps: number;
        /** 1% low, expressed as fps. */
        readonly low: number;
        /** False once the game pinned a preset with setQuality(). */
        readonly auto: boolean;
        /** What each preset resolves to on this device. */
        readonly presets: CudicPerfRatios;
        on(event: 'quality', fn: (e: { quality: CudicQuality; ratio: number; source: 'auto' | 'game' }) => void): () => void;
        on(event: 'sample', fn: (e: CudicPerfSample) => void): () => void;
        off(event: 'quality' | 'sample', fn: (arg: never) => void): void;
        /** 'auto' hands control back to the tuner. */
        setQuality(quality: CudicQuality | 'auto'): CudicQuality;
        /** Size a canvas backing store to its CSS box × the ratio. */
        fit(canvas: HTMLCanvasElement, options?: { width?: number; height?: number; ratio?: number }): CudicPerfSize | null;
        readonly version: number;
    };

    /** One-call leaderboards; the server keeps each player's best. */
    const CudicScores: {
        submit(score: number): Promise<CudicScoreResult>;
        /** Top rows: default 10, capped at 50. Public, so it works signed out. */
        top(limit?: number): Promise<CudicScoreRow[]>;
        readonly version: number;
    };

    /** Per-player achievements. A repeat unlock is ok, with first:false. */
    const CudicAch: {
        unlock(code: string): Promise<CudicAchResult>;
        readonly version: number;
    };

    /** The FPS and load overlay; also opened by Alt+Shift+S and the phone button. */
    const CudicStats: {
        show(): void;
        hide(): void;
        toggle(): void;
        isOpen(): boolean;
    };

    /** On-screen controls for phones; taps become ordinary key events. */
    const CudicTouch: {
        /** Mounts the defaults on touch-first devices only; null on a desktop. */
        auto(spec?: string | CudicTouchOptions): HTMLElement | null;
        mount(options?: CudicTouchOptions): HTMLElement;
        show(): boolean;
        hide(): boolean;
        unmount(): void;
        readonly mounted: boolean;
        readonly version: number;
    };

    /** Gamepads, read inside the sandboxed frame — nothing is stored or sent. */
    const CudicPad: {
        readonly supported: boolean;
        get(index?: number): CudicPadSnapshot | null;
        pads(): Gamepad[];
        on(type: CudicPadEvent, fn: (e: CudicPadEventPayload) => void): () => void;
        off(type: CudicPadEvent, fn: (e: CudicPadEventPayload) => void): void;
        start(): boolean;
        stop(): boolean;
        /** Axis change threshold, default 0.18. */
        deadzone: number;
        readonly version: number;
    };

    /** A soundtrack from the Music Lab, played from the public track endpoint. */
    const CudicMusic: {
        /** Resolves 'playing', or 'pending' while audio waits for a gesture. */
        play(trackId: string): Promise<'playing' | 'pending'>;
        stop(): void;
        volume(v: number): void;
        readonly version: number;
    };
}
