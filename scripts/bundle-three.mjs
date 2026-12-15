// Refresh the vendored Three.js module after installing the pinned build tools
// in a temporary directory. The website and Docker image have no npm install step.
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const tools=createRequire(resolve(process.argv[2],'package.json'));
const {build,version}=tools('esbuild');
const {REVISION}=tools('three');
if(REVISION!=='187'||version!=='0.27.3')throw Error('Use three@0.187.0 and esbuild@0.27.3');
const license=await readFile(resolve(process.argv[2],'node_modules/three/LICENSE'),'utf8');
const {outputFiles}=await build({
  stdin:{contents:`export { WebGLRenderer, Scene, PerspectiveCamera, Mesh, BufferGeometry, BufferAttribute,
    DataTexture, RGBAFormat, RGBFormat, RedFormat, FloatType, LinearFilter, Float16BufferAttribute,
    RawShaderMaterial, DoubleSide, ExternalTexture, Texture, LinearMipmapLinearFilter, RepeatWrapping,
    WebGLRenderTarget, GLSL3, Vector2, Vector3, Vector4, SRGBColorSpace } from 'three';`,
    resolveDir:resolve(process.argv[2])},
  bundle:true,format:'esm',minify:true,write:false,banner:{js:'/*! Three.js r187\n'+license+'*/'},
});
await writeFile(new URL('../public/three.js.gz',import.meta.url),gzipSync(outputFiles[0].contents,{level:9}));
