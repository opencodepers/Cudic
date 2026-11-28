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
}
