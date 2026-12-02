import { Emitter } from "../emitter";
import { Census, type CensusSummary } from "../census";
import { emitPsMain } from "../emit/ps";
import { emitBindLayout } from "./bind-layout";
import { emitUniformDeclarations } from "./uniforms";
import { PROG_BIND, type CompiledPs } from "./index";
import type { AlphaTest } from "../emit/expr";
import type { SamplerSpec } from "../../../shared/dx-sampler";
import type { ComparisonSamplerSet } from "../emit/tex";

export interface FixedVertexPixelShader {
    declarations: string;
    fragment: string;
    texcoordCount: number;
    census: CensusSummary;
}

/** Link a PS to emitFfpShader's vertex ABI, preserving its transforms, lights and texgen. */
export function linkFixedVertexPixelShader(
    ps: CompiledPs, alphaTest: AlphaTest | null, cubeMask: number, volumeMask: number,
    comparisonMask: number, comparisonSamplers: ComparisonSamplerSet,
    samplerStates: ReadonlyMap<number, SamplerSpec>, projectedStages: number, flatShading: boolean,
): FixedVertexPixelShader {
    const emitter = new Emitter();
    emitUniformDeclarations(emitter, {
        vsBinding: PROG_BIND.VS_UNIFORM, psBinding: PROG_BIND.PS_UNIFORM,
        vsConstantCount: 0, psConstantCount: ps.analysis.constantCount,
        hasPixelShader: true, usesLegacyBumpEnv: ps.analysis.usesLegacyBumpEnv,
        ffpStages: 8, skipVertex: true,
    });
    const samplers = [...ps.analysis.samplers].sort((a, b) => a - b);
    emitBindLayout(emitter, {
        hasTexture: samplers.length > 0, fragSamplers: samplers, cubeMask, volumeMask,
        comparisonMask, programmablePixel: true, samplerBinding: PROG_BIND.SAMPLER,
        textureBase: PROG_BIND.TEX_BASE, hybridSamplerBase: PROG_BIND.HYBRID_SAMPLER_BASE,
    });
    const texcoordCount = Math.max(1, ...[...ps.analysis.readsTexcoord].map(n => n + 1));
    if (texcoordCount > 8) throw new Error("Fixed-function vertices supply TEXCOORD0..7 only");
    const flat = flatShading ? " @interpolate(flat)" : "";
    emitter.line(`struct PsInput {
        @builtin(position) pos: vec4<f32>,
        ${ps.analysis.readsVFace ? "@builtin(front_facing) frontFacing: bool," : ""}
        @location(0)${flat} col0: vec4<f32>,
        @location(1) fog: f32,
        @location(2)${flat} col1: vec4<f32>,
        @location(3) clipA: vec4<f32>,
        @location(4) clipB: vec2<f32>,
        ${Array.from({ length: texcoordCount }, (_, n) => `@location(${5 + n}) tex${n}: vec4<f32>,`).join("\n")}
    }`);
    const census = new Census();
    const fragment = emitPsMain(ps.prog, ps.analysis, alphaTest, cubeMask, projectedStages,
        ps.prog.major < 3 ? {
            enabled: "psc.fogParams.w > 0.0", mode: "psc.fogParams.w",
            start: "psc.fogParams.x", end: "psc.fogParams.y", density: "psc.fogParams.z",
            color: "psc.fogColor", clipZ: "(in.pos).z / max((in.pos).w, 1e-8)",
            // FFP carries the amount of fog; the PS epilogue expects visibility.
            clipW: "(in.pos).w", specularAlpha: "1.0 - in.fog",
        } : null, census, comparisonSamplers, volumeMask, samplerStates, true, false);
    return { declarations: emitter.toString(), fragment, texcoordCount, census: census.summary() };
}
