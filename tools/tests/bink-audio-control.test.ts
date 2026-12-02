import { expect, spyOn, test } from "bun:test";
import { BinkW32, binkWaitTargetMs } from "../../src/worker/modules/binkw32";
import { videoEngine } from "../../src/video/video-engine";
import { Mem } from "../../src/worker/core/memory/mem-accessor";
import {
    createAudioRingBuffer, setCtrl, getCtrl, CTRL_STATE, CTRL_PLAY_CURSOR,
    STATE_PLAYING, STATE_PAUSED,
} from "../../src/audio/audio-ring-buffer";

test("Bink holds a suspended audio clock, and pause retains the consumer's position", () => {
    const now = spyOn(performance, "now").mockReturnValue(20_000);
    const mem = new Uint8Array(0x1000);
    Mem.bind(() => mem);
    const bink = new BinkW32() as any;
    bink.initialize({ getCurrentMemory: () => mem });
    const sab = createAudioRingBuffer(192000, { channels: 2, sampleRate: 48000, bitsPerSample: 16 }, true);
    setCtrl(sab, CTRL_STATE, STATE_PLAYING);
    setCtrl(sab, CTRL_PLAY_CURSOR, 96000); // 500 ms into the sound
    const s = {
        engineHandle: 12345, audioCtrl: new Int32Array(sab, 0, 32),
        paused: false, eof: false, fps: 30, lastFrameMs: performance.now() - 10_000,
        lastPlayCursor: 96000, audioWrapCount: 0, audioBaselineMs: 0, audioBaselineFrame: 0, frameDecodeCount: 30,
    };
    bink.sessions.set(0x100, s);
    const sessions = (videoEngine as any).sessions;
    sessions.set(12345, { sab, audioPlaybackStarted: true });
    try {
        // Even after 10 seconds of host suspension, do not decode past 500 ms.
        expect(bink.exports["_BinkWait@4"](null, mem, [0x100])).toBe(1);
        expect(bink.exports["_BinkPause@8"](null, mem, [0x100, 1])).toBe(1);
        expect(getCtrl(sab, CTRL_STATE)).toBe(STATE_PAUSED);
        expect(bink.exports["_BinkWait@4"](null, mem, [0x100])).toBe(1);
        expect(bink.exports["_BinkPause@8"](null, mem, [0x100, 0])).toBe(0);
        expect(getCtrl(sab, CTRL_STATE)).toBe(STATE_PLAYING);
        expect(getCtrl(sab, CTRL_PLAY_CURSOR)).toBe(96000);
        setCtrl(sab, CTRL_PLAY_CURSOR, 192000 - 4);
        s.frameDecodeCount = 20;
        expect(bink.exports["_BinkWait@4"](null, mem, [0x100])).toBe(0);
        s.audioBaselineFrame = 20;
        s.frameDecodeCount = 30;
        setCtrl(sab, CTRL_PLAY_CURSOR, 96000);
        expect(bink.exports["_BinkShouldSkip@4"](null, mem, [0x100])).toBe(1);
    } finally { sessions.delete(12345); now.mockRestore(); }
});

test("Bink anchors audio after preroll without asking for unbuffered playback", () => {
    const mem = new Uint8Array(0x1000);
    Mem.bind(() => mem);
    const bink = new BinkW32() as any;
    bink.initialize({ getCurrentMemory: () => mem });
    const sab = createAudioRingBuffer(192000, { channels: 2, sampleRate: 48000, bitsPerSample: 16 }, true);
    setCtrl(sab, CTRL_STATE, STATE_PLAYING);
    const s = {
        engineHandle: 12345, audioCtrl: new Int32Array(sab, 0, 32),
        fps: 30, lastPlayCursor: 0, audioWrapCount: 0, audioBaselineMs: -1, audioBaselineFrame: 0, frameDecodeCount: 29,
    };
    const decode = spyOn(videoEngine, "doFrame").mockReturnValue(true);
    try {
        bink._decodeFrame(s, 0x100);
        expect(s.frameDecodeCount).toBe(30);
        expect(s.audioBaselineMs).toBe(0);
        expect(s.audioBaselineFrame).toBe(30);
        expect(binkWaitTargetMs(s, 1000 / 30)).toBeCloseTo(0);
        bink._decodeFrame(s, 0x100);
        expect(binkWaitTargetMs(s, 1000 / 30)).toBeCloseTo(1000 / 30);
    } finally { decode.mockRestore(); }
});
