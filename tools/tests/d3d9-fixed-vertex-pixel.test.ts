import { expect, test } from "bun:test";
import fixtures from "./fixtures/d3dx-shader-asm.json";
import { D3D9Device, emitFfpShader } from "../../src/worker/backends/webgpu/d3d9/d3d9-device";
import { compilePixelShader } from "../../src/worker/backends/webgpu/d3d9/shader";
import { linkFixedVertexPixelShader } from "../../src/worker/backends/webgpu/d3d9/shader/link/fixed-vertex-pixel";
import { probeOfflineWgslValidator, validateWgslOffline } from "../d3d9-parity/wgsl-validator";

const validator = probeOfflineWgslValidator();

for (const name of ["ps_1_1_coissue", "ps_2_0_texld"]) {
    test(`fixed-function vertices retain their pixel shader: ${name}`, () => {
        const fixture = fixtures.cases.find(f => f.name === name)!;
        const ps = compilePixelShader(new Uint32Array(fixture.tokens));
        const pixelShader = linkFixedVertexPixelShader(ps, null, 0, 0, 0, new Set(), new Map(), 0, false);
        const wgsl = emitFfpShader({
            inputFields: ["@location(0) pos: vec3<f32>", "@location(1) uv: vec2<f32>"],
            hasRhw: false, hasTex: true, lit: false, stageCount: pixelShader.texcoordCount,
            texCoordExprs: ["vec4<f32>(input.uv, 0.0, 1.0)"],
            colorExpr: "vec4<f32>(1.0)", specularExpr: "vec4<f32>(0.0)",
            normalExpr: "vec3<f32>(0.0, 0.0, 1.0)", alphaTest: null, pixelShader,
        });
        expect(wgsl).toContain("u.mvp");
        expect(wgsl).toContain("fn fs_main(in: PsInput)");
        expect(wgsl).toContain("var<uniform> psc: PsUniforms");
        expect(wgsl).toContain("(in.pos).w, 1.0 - in.fog, 0.0");
        expect(wgsl).not.toContain("var texSampler:");
        expect(pixelShader.census.total).toBeGreaterThan(0);
        const proto = D3D9Device.prototype as any;
        expect(proto.isProgrammable.call({ getActivePsShader: () => ps })).toBe(true);
        if (validator.available) {
            const result = validateWgslOffline(wgsl, validator);
            expect(result.status, result.diagnostics).toBe("passed");
        }
    });
}
