// Match Chromium's documented SwiftShader canvas interop workaround in CI.
// Native measurements leave the software flags unset and report the adapter.
export function launchOptions(){
 const software=process.env.PARTICLE_ATLAS_SOFTWARE==='1';
 return {channel:'chromium',headless:true,...(process.env.PARTICLE_ATLAS_CHROMIUM?{executablePath:process.env.PARTICLE_ATLAS_CHROMIUM}:{}),args:['--no-sandbox','--enable-unsafe-webgpu','--enable-webgpu-developer-features',...(software?['--use-angle=swiftshader','--use-webgpu-adapter=swiftshader','--enable-unsafe-swiftshader','--enable-dawn-features=allow_unsafe_apis','--disable-gpu-sandbox','--use-vulkan=swiftshader','--enable-features=Vulkan']:[])]};
}
