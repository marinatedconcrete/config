# Changelog

## [2.0.3](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v2.0.2...kustomize-unifi-network-application@v2.0.3) (2027-01-02)


### Bug Fixes

* mount the script ConfigMaps read-only with mode 0555 ([#1645](https://github.com/marinatedconcrete/config/issues/1645)) ([bf2f62c](https://github.com/marinatedconcrete/config/commit/bf2f62c34087a0f04ab282430031ae2d3779e259))


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v10.6.111 ([#1570](https://github.com/marinatedconcrete/config/issues/1570)) ([4d0e071](https://github.com/marinatedconcrete/config/commit/4d0e0714ab6eb6283e75f386754b9db4e6668ed4))
* **package:** update unifi ([#1563](https://github.com/marinatedconcrete/config/issues/1563)) ([759aa70](https://github.com/marinatedconcrete/config/commit/759aa70dab4620db9471ed6a9a2e9bec519821da))

## [2.0.2](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v2.0.1...kustomize-unifi-network-application@v2.0.2) (2026-12-23)


### Bug Fixes

* **unifi:** reduce shared CPU requests to 25m each ([#1556](https://github.com/marinatedconcrete/config/issues/1556)) ([b424e97](https://github.com/marinatedconcrete/config/commit/b424e9759537f1b10f86cd853f5fef6082d336d8))


### Documentation Updates

* link the kustomize-&lt;name&gt;.yml release asset in the component READMEs ([#1190](https://github.com/marinatedconcrete/config/issues/1190)) ([bd58444](https://github.com/marinatedconcrete/config/commit/bd5844482558293e135097a8ae33cb479008cb02))
* name the required components in the component READMEs ([5a218e7](https://github.com/marinatedconcrete/config/commit/5a218e767cf988263f2d49ca1754606120faf69e))


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:10.6.109 docker digest to 6894641 ([#1480](https://github.com/marinatedconcrete/config/issues/1480)) ([023f9a9](https://github.com/marinatedconcrete/config/commit/023f9a9b15a4ebc61402067525b9100073ad4b27))
* **package:** update lscr.io/linuxserver/unifi-network-application:10.6.109 docker digest to a353d99 ([#1329](https://github.com/marinatedconcrete/config/issues/1329)) ([7ccd8b4](https://github.com/marinatedconcrete/config/commit/7ccd8b4815d194551bc5199fc65d793d7e4b5a38))
* **package:** update lscr.io/linuxserver/unifi-network-application:10.6.109 docker digest to f513921 ([#1276](https://github.com/marinatedconcrete/config/issues/1276)) ([83291c2](https://github.com/marinatedconcrete/config/commit/83291c231299cc1b52f02fb8c8a737b2dc0a7a52))
* **package:** update mongo docker tag to v8.0.40 ([b7f8ef5](https://github.com/marinatedconcrete/config/commit/b7f8ef5dd01aa684300f615bd99c9033312c0a79))
* **package:** update unifi ([#1114](https://github.com/marinatedconcrete/config/issues/1114)) ([67ead57](https://github.com/marinatedconcrete/config/commit/67ead576625325dfa75722af1fcf727d35a2e1b2))

## [2.0.1](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v2.0.0...kustomize-unifi-network-application@v2.0.1) (2026-11-19)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:10.6.109 docker digest to 053a608 ([#1053](https://github.com/marinatedconcrete/config/issues/1053)) ([e76cf46](https://github.com/marinatedconcrete/config/commit/e76cf465f71fb84f9203f2a429d5dd6575721d7d))
* **package:** update mongo docker tag to v8.0.38 ([a9bc5c6](https://github.com/marinatedconcrete/config/commit/a9bc5c6a63b94b3cebc5cacd564d2bd2786fbaee))

## [2.0.0](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.2.4...kustomize-unifi-network-application@v2.0.0) (2026-11-11)


### ⚠ BREAKING CHANGES

* **unifi-network-application:** the pod runs in a user namespace.  Each node must support user namespaces, or the pod does not start.  The volumes of the pod must support idmapped mounts.  A consumer that sets

### Features

* **unifi-network-application:** run in a user namespace with fewer capabilities ([#1033](https://github.com/marinatedconcrete/config/issues/1033)) ([bd34725](https://github.com/marinatedconcrete/config/commit/bd3472583c88ec60d9a69262b31e94c3cb62047b))


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:10.6.109 docker digest to f782b39 ([#1032](https://github.com/marinatedconcrete/config/issues/1032)) ([1b50b82](https://github.com/marinatedconcrete/config/commit/1b50b82a35380480d15bdbfc8268ebbfcc4136f5))

## [1.2.4](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.2.3...kustomize-unifi-network-application@v1.2.4) (2026-11-06)


### Other Changes

* **package:** update unifi ([#978](https://github.com/marinatedconcrete/config/issues/978)) ([ed74be3](https://github.com/marinatedconcrete/config/commit/ed74be375bfa0eb075ac273e3fc7cfd01c1285b4))

## [1.2.3](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.2.2...kustomize-unifi-network-application@v1.2.3) (2026-10-24)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v10.6.109 ([#951](https://github.com/marinatedconcrete/config/issues/951)) ([61c8de4](https://github.com/marinatedconcrete/config/commit/61c8de459e46ccf0dcf2faacd5175ee167d67e3e))

## [1.2.2](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.2.1...kustomize-unifi-network-application@v1.2.2) (2026-10-21)


### Other Changes

* **package:** update mongo docker tag to v8.0.34 ([#935](https://github.com/marinatedconcrete/config/issues/935)) ([c4ee035](https://github.com/marinatedconcrete/config/commit/c4ee035a230002d7ade8dbd1b05b8d4042dea6a8))

## [1.2.1](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.2.0...kustomize-unifi-network-application@v1.2.1) (2026-10-17)


### Documentation Updates

* require ASD-STE100 for documentation and comments ([#872](https://github.com/marinatedconcrete/config/issues/872)) ([afaf6fd](https://github.com/marinatedconcrete/config/commit/afaf6fd9c5a619b1a899fb089a7719b3db4791f8))


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v10.6.106 ([#913](https://github.com/marinatedconcrete/config/issues/913)) ([7d89a6b](https://github.com/marinatedconcrete/config/commit/7d89a6b24ed36c272390417f35a43f2c6900d772))
* **package:** update unifi ([#906](https://github.com/marinatedconcrete/config/issues/906)) ([c73403c](https://github.com/marinatedconcrete/config/commit/c73403cd4242918617c53cdf1e0e09be37cc0985))

## [1.2.0](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.31...kustomize-unifi-network-application@v1.2.0) (2026-06-20)


### Features

* **unifi:** harden the mongodb container ([#790](https://github.com/marinatedconcrete/config/issues/790)) ([f5f93e9](https://github.com/marinatedconcrete/config/commit/f5f93e9462bfeac5330eef968d7213910df647f4))


### Other Changes

* **package:** update unifi to v8.0.24 ([#758](https://github.com/marinatedconcrete/config/issues/758)) ([879987f](https://github.com/marinatedconcrete/config/commit/879987f42b7f9f3914d9893fdbdc8ce1516cdc69))
* **package:** update unifi to v8.0.26 ([#773](https://github.com/marinatedconcrete/config/issues/773)) ([f473dec](https://github.com/marinatedconcrete/config/commit/f473dec522833cc30013445b9d1973b6b497c982))

## [1.1.31](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.30...kustomize-unifi-network-application@v1.1.31) (2026-05-31)


### Other Changes

* **package:** update busybox docker tag to v1.38.0 ([933cbea](https://github.com/marinatedconcrete/config/commit/933cbeadbeab965c219e0e4f59f132c3109a2acd))

## [1.1.30](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.29...kustomize-unifi-network-application@v1.1.30) (2026-05-24)


### Other Changes

* **package:** update unifi ([0744e78](https://github.com/marinatedconcrete/config/commit/0744e782c76120195eb888b972815d0c6a6871c2))

## [1.1.29](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.28...kustomize-unifi-network-application@v1.1.29) (2026-05-12)


### Bug Fixes

* bump initial mongodb pvc size ([#716](https://github.com/marinatedconcrete/config/issues/716)) ([5994889](https://github.com/marinatedconcrete/config/commit/5994889f3d58c5cd87f8827fa6b6afdeca37145e))
* MongoDB workaround for newer kernels ([#715](https://github.com/marinatedconcrete/config/issues/715)) ([21bb498](https://github.com/marinatedconcrete/config/commit/21bb49834ea85b3a38012ab6a8f80f32b6ca1a36))

## [1.1.28](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.27...kustomize-unifi-network-application@v1.1.28) (2026-03-19)


### Other Changes

* **package:** update unifi ([#662](https://github.com/marinatedconcrete/config/issues/662)) ([e3832b8](https://github.com/marinatedconcrete/config/commit/e3832b80f7a143e6a8a0e120eed28d3d4d4f5e6a))

## [1.1.27](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.26...kustomize-unifi-network-application@v1.1.27) (2026-03-06)


### Other Changes

* **package:** update mongo docker tag to v8.0.19 ([732d0af](https://github.com/marinatedconcrete/config/commit/732d0afe08e4bcb00c42fca9bdbbab7e25b6a5cb))
* **package:** update unifi ([#633](https://github.com/marinatedconcrete/config/issues/633)) ([9855968](https://github.com/marinatedconcrete/config/commit/985596872f4e4bf33a181dd85051a0dae95bf820))

## [1.1.26](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.25...kustomize-unifi-network-application@v1.1.26) (2026-01-29)


### Other Changes

* **package:** update unifi ([#623](https://github.com/marinatedconcrete/config/issues/623)) ([e009874](https://github.com/marinatedconcrete/config/commit/e00987440931eb4e642be514faaeef4f749e7ddf))

## [1.1.25](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.24...kustomize-unifi-network-application@v1.1.25) (2025-12-28)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v10.0.162 ([#599](https://github.com/marinatedconcrete/config/issues/599)) ([d1d89c3](https://github.com/marinatedconcrete/config/commit/d1d89c3ec52c5af3de1bd2d3873290126dd6a201))

## [1.1.24](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.23...kustomize-unifi-network-application@v1.1.24) (2025-12-25)


### Other Changes

* **package:** update mongo docker tag to v8.0.17 ([b3d3ea7](https://github.com/marinatedconcrete/config/commit/b3d3ea7e3a6b514740e4340fb8979398fe1a0863))
* **package:** update unifi ([#586](https://github.com/marinatedconcrete/config/issues/586)) ([da723b8](https://github.com/marinatedconcrete/config/commit/da723b816c2b11945b86fa189fd0dab589f1e61a))

## [1.1.23](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.22...kustomize-unifi-network-application@v1.1.23) (2025-12-05)


### Bug Fixes

* Actually pin mongodb to 8.0.x ([#560](https://github.com/marinatedconcrete/config/issues/560)) ([8808432](https://github.com/marinatedconcrete/config/commit/8808432e4c0d154ca92f71f02b03d3f34cbe66d1))


### Other Changes

* **package:** update mongo docker tag to v8.0.16 ([#562](https://github.com/marinatedconcrete/config/issues/562)) ([679a892](https://github.com/marinatedconcrete/config/commit/679a89233fb69a1308dfe419072bb12cb12e26a8))

## [1.1.22](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.21...kustomize-unifi-network-application@v1.1.22) (2025-12-04)


### Bug Fixes

* Revert mongodb to 8.0.x ([#554](https://github.com/marinatedconcrete/config/issues/554)) ([c36089d](https://github.com/marinatedconcrete/config/commit/c36089d4c23cb987efa6e5c84e86797b432610c8))


### Other Changes

* **main:** release ansible-collection 1.1.1 ([#521](https://github.com/marinatedconcrete/config/issues/521)) ([625f2db](https://github.com/marinatedconcrete/config/commit/625f2db10d0378acb2b2caaa9dfdef9a3afb923a))
* **package:** update unifi ([#556](https://github.com/marinatedconcrete/config/issues/556)) ([6420963](https://github.com/marinatedconcrete/config/commit/64209636373d2a4944cb7b542f724ee9155aa55d))

## [1.1.21](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.20...kustomize-unifi-network-application@v1.1.21) (2025-11-26)


### Other Changes

* **package:** update busybox:1.37.0 docker digest to e3652a0 ([6399c78](https://github.com/marinatedconcrete/config/commit/6399c78290dd0bae24fa22284c4169e18c39fa29))
* **package:** update busybox:1.37.0 docker digest to fba0711 ([6bfcbeb](https://github.com/marinatedconcrete/config/commit/6bfcbebc45925a438e6449a450b1758c36557377))
* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v10 ([#549](https://github.com/marinatedconcrete/config/issues/549)) ([7ba20f2](https://github.com/marinatedconcrete/config/commit/7ba20f2d2be047e56c78bea93ba23b06344dcc61))
* **package:** update mongo docker tag to v8.2.1 ([0b35438](https://github.com/marinatedconcrete/config/commit/0b354384b615c107267714dcef0efe0482ae5b34))
* **package:** update mongo docker tag to v8.2.2 ([85d783e](https://github.com/marinatedconcrete/config/commit/85d783e9e24b6792636e663bb57b94adf62f577c))
* **package:** update mongo:8.0.15 docker digest to bc0c381 ([7a9c6fb](https://github.com/marinatedconcrete/config/commit/7a9c6fb9cf320d8476c8e88e1f1eacb5a4602c21))
* **package:** update mongo:8.2.1 docker digest to 7d1a1a6 ([3f06e81](https://github.com/marinatedconcrete/config/commit/3f06e8169dd43f38839d04d4a651094624b13101))
* **package:** update mongo:8.2.1 docker digest to e64a984 ([d7935c0](https://github.com/marinatedconcrete/config/commit/d7935c0ada1bd8ede73f1a38a07ef586fb44c59f))

## [1.1.20](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.19...kustomize-unifi-network-application@v1.1.20) (2025-10-22)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v9.5.21 ([311a0d9](https://github.com/marinatedconcrete/config/commit/311a0d9ceb674047589b3022a89b305fd1a4995e))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.5.21 docker digest to 78abb35 ([938bafb](https://github.com/marinatedconcrete/config/commit/938bafb8b3210e173fdeec349e008904140bb09e))

## [1.1.19](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.18...kustomize-unifi-network-application@v1.1.19) (2025-10-15)


### Other Changes

* **main:** release kustomize-unifi-network-application 1.1.18 ([#512](https://github.com/marinatedconcrete/config/issues/512)) ([7494d25](https://github.com/marinatedconcrete/config/commit/7494d251781ba3ddc6ee5980b0392576313d2d19))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.4.19 docker digest to 6e44301 ([46632fc](https://github.com/marinatedconcrete/config/commit/46632fc4f9f5f990968a15533bed3767f893d39e))
* **package:** update mongo docker tag to v8.0.15 ([356876d](https://github.com/marinatedconcrete/config/commit/356876d0c1d1137df5ac4bbed072b448709dcd49))
* **package:** update mongo:8.0.15 docker digest to 41e48e7 ([f11f032](https://github.com/marinatedconcrete/config/commit/f11f03227a236f0b2e1e7ec4052231cef5662797))
* **package:** update mongo:8.0.15 docker digest to c236849 ([f847d11](https://github.com/marinatedconcrete/config/commit/f847d11c50ecb1306c6b8c80bc70c4f38bfdffd8))
* **package:** update unifi ([f8f24b9](https://github.com/marinatedconcrete/config/commit/f8f24b904c5547649ea7a6412a3dbcf694de0ff4))

## [1.1.18](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.17...kustomize-unifi-network-application@v1.1.18) (2025-10-05)


### Other Changes

* **main:** release kustomize-unifi-network-application 1.1.18 ([#507](https://github.com/marinatedconcrete/config/issues/507)) ([464c296](https://github.com/marinatedconcrete/config/commit/464c2963f80554b16cdcbced5b472dbc48db9106))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.4.19 docker digest to a0acbc9 ([546f492](https://github.com/marinatedconcrete/config/commit/546f4922daa7d2102b4aa67c3bbfe8ef0219ca11))
* **package:** update mongo:8.0.14 docker digest to 6eaaf8b ([5d18235](https://github.com/marinatedconcrete/config/commit/5d1823583d08f6ee99773f3101f6fbdcfca55017))

## [1.1.18](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.17...kustomize-unifi-network-application@v1.1.18) (2025-10-05)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:9.4.19 docker digest to a0acbc9 ([546f492](https://github.com/marinatedconcrete/config/commit/546f4922daa7d2102b4aa67c3bbfe8ef0219ca11))
* **package:** update mongo:8.0.14 docker digest to 6eaaf8b ([5d18235](https://github.com/marinatedconcrete/config/commit/5d1823583d08f6ee99773f3101f6fbdcfca55017))

## [1.1.17](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.16...kustomize-unifi-network-application@v1.1.17) (2025-09-27)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:9.4.19 docker digest to bba8e9e ([36692a1](https://github.com/marinatedconcrete/config/commit/36692a143e9d5f7aa01449a11433692e30c062bd))
* **package:** update mongo docker tag to v8.0.14 ([6c86d48](https://github.com/marinatedconcrete/config/commit/6c86d485efd69433447b4121c9dba7477d5a5777))
* **package:** update mongo:8.0.13 docker digest to 7acbcf3 ([77caa8e](https://github.com/marinatedconcrete/config/commit/77caa8e395a78a5e14ed776db90e3610d9f272f2))
* **package:** update mongo:8.0.13 docker digest to c750922 ([2139aae](https://github.com/marinatedconcrete/config/commit/2139aaef9681ce1e84ac06d466742f26409ee338))
* **package:** update unifi ([d5e55c6](https://github.com/marinatedconcrete/config/commit/d5e55c619f6860319bb722b043206e119a54fe49))

## [1.1.16](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.15...kustomize-unifi-network-application@v1.1.16) (2025-09-03)


### Other Changes

* **package:** update mongo:8.0.13 docker digest to f4a9789 ([b0a2d01](https://github.com/marinatedconcrete/config/commit/b0a2d0170713e417b33c21e32b31c2d775b5d1e0))

## [1.1.15](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.14...kustomize-unifi-network-application@v1.1.15) (2025-08-30)


### Other Changes

* **package:** update busybox:1.37.0 docker digest to ab33eac ([#470](https://github.com/marinatedconcrete/config/issues/470)) ([9aea864](https://github.com/marinatedconcrete/config/commit/9aea8640b1475c04febd7e4094f7710bdcde23a1))
* **package:** update mongo docker tag to v8.0.13 ([e542a15](https://github.com/marinatedconcrete/config/commit/e542a15b64309f4b732a02a2945d7dd55d7ed7ba))

## [1.1.14](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.13...kustomize-unifi-network-application@v1.1.14) (2025-08-16)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v9.3.45 ([17155dc](https://github.com/marinatedconcrete/config/commit/17155dc581f4a5f6b8d65b902aa17637a84e1f86))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.2.87 docker digest to 0a757b4 ([37fe51d](https://github.com/marinatedconcrete/config/commit/37fe51d1b505c1917f3eb7ee4d53e1a5da36b603))
* **package:** update mongo docker tag to v8.0.12 ([c366fd8](https://github.com/marinatedconcrete/config/commit/c366fd8952bca3761ba6ef9761e078b85c36a236))
* **package:** update unifi ([a518e54](https://github.com/marinatedconcrete/config/commit/a518e5438e51d1adeb54cfa16fba6ae95025026c))
* **package:** update unifi ([7c0c648](https://github.com/marinatedconcrete/config/commit/7c0c6486e30c96121f227a88ccb6d8fa2e81c096))

## [1.1.13](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.12...kustomize-unifi-network-application@v1.1.13) (2025-07-18)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:9.2.87 docker digest to 0b6febc ([ab5779c](https://github.com/marinatedconcrete/config/commit/ab5779c3991af42214b51b5e92aafab964faac55))
* **package:** update mongo docker tag to v8.0.11 ([b5e32ac](https://github.com/marinatedconcrete/config/commit/b5e32ac65b0928bdb80029149ced26af6fa384b0))
* **package:** update mongo:8.0.11 docker digest to dca8d11 ([f74e2a5](https://github.com/marinatedconcrete/config/commit/f74e2a5f3b32a14eed17f0565590bd50efe44152))
* **package:** update mongo:8.0.11 docker digest to f331890 ([034266e](https://github.com/marinatedconcrete/config/commit/034266e7be7de2324e633b39265e8a9430d78f5f))
* **package:** update unifi ([b50afd1](https://github.com/marinatedconcrete/config/commit/b50afd11122c4cf849537293f4924c362754fc91))

## [1.1.12](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.11...kustomize-unifi-network-application@v1.1.12) (2025-07-02)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v9.2.87 ([bcc6eb4](https://github.com/marinatedconcrete/config/commit/bcc6eb4c1651800b0a2889545a799ad610ce98e4))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.1.120 docker digest to 304bb6b ([db2be81](https://github.com/marinatedconcrete/config/commit/db2be816eab32cede331b5811d3bf33636e8a6ff))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.2.87 docker digest to 9d10634 ([08910d6](https://github.com/marinatedconcrete/config/commit/08910d640b6cc29b706b588039918ac68df8f7df))
* **package:** update mongo:8.0.10 docker digest to 98028cf ([a602ce6](https://github.com/marinatedconcrete/config/commit/a602ce697240f8285c52f3ee39bed257a805f5e7))

## [1.1.11](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.10...kustomize-unifi-network-application@v1.1.11) (2025-06-07)


### Bug Fixes

* Fix new installs of Unifi ([#407](https://github.com/marinatedconcrete/config/issues/407)) ([d062194](https://github.com/marinatedconcrete/config/commit/d0621946055f7400a14c5f98ec755ef903ae318b))


### Other Changes

* **main:** release kustomize-unifi-network-application 1.1.10 ([#390](https://github.com/marinatedconcrete/config/issues/390)) ([4364908](https://github.com/marinatedconcrete/config/commit/43649085dcf503a00e20bf8ea83c249794cc04a2))
* **package:** update busybox:1.37.0 docker digest to 3308bdf ([ccddcf0](https://github.com/marinatedconcrete/config/commit/ccddcf048a8c8d601011f87628c0ac25784d5d01))
* **package:** update busybox:1.37.0 docker digest to f64ff79 ([21df67d](https://github.com/marinatedconcrete/config/commit/21df67de4a505f3819a0d1c9cb7d9f20c1680966))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.1.120 docker digest to 685dc8e ([#406](https://github.com/marinatedconcrete/config/issues/406)) ([cb408af](https://github.com/marinatedconcrete/config/commit/cb408af615cea4c68c508b32b600c5ccadba93ae))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.1.120 docker digest to dd5ef5b ([f30757c](https://github.com/marinatedconcrete/config/commit/f30757c741a5c3f87b2c4e89bf590df1e166b2be))
* **package:** update mongo docker tag to v7.0.21 ([fdc83a2](https://github.com/marinatedconcrete/config/commit/fdc83a255af75b7c0c89596a35e6700a56208223))
* **package:** update mongo docker tag to v8 ([#290](https://github.com/marinatedconcrete/config/issues/290)) ([e76f960](https://github.com/marinatedconcrete/config/commit/e76f96096b8a0c4fe46300d65db4a15b6ae6f102))
* **package:** update unifi ([39e8188](https://github.com/marinatedconcrete/config/commit/39e818881fee402b71f89ebf946ce32d6bc88371))

## [1.1.10](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.9...kustomize-unifi-network-application@v1.1.10) (2025-06-06)


### Other Changes

* **main:** release kustomize-unifi-network-application 1.1.10 ([#384](https://github.com/marinatedconcrete/config/issues/384)) ([b5184be](https://github.com/marinatedconcrete/config/commit/b5184beb9fe050599351dea621cfc0c74d84961c))
* **package:** update busybox:1.37.0 docker digest to 3308bdf ([ccddcf0](https://github.com/marinatedconcrete/config/commit/ccddcf048a8c8d601011f87628c0ac25784d5d01))
* **package:** update busybox:1.37.0 docker digest to f64ff79 ([21df67d](https://github.com/marinatedconcrete/config/commit/21df67de4a505f3819a0d1c9cb7d9f20c1680966))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.1.120 docker digest to 685dc8e ([#406](https://github.com/marinatedconcrete/config/issues/406)) ([cb408af](https://github.com/marinatedconcrete/config/commit/cb408af615cea4c68c508b32b600c5ccadba93ae))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.1.120 docker digest to 948db51 ([7938da5](https://github.com/marinatedconcrete/config/commit/7938da556d051853169f21556af4087631e64195))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.1.120 docker digest to dd5ef5b ([f30757c](https://github.com/marinatedconcrete/config/commit/f30757c741a5c3f87b2c4e89bf590df1e166b2be))
* **package:** update mongo:7.0.20 docker digest to 30e5dc2 ([c914bf5](https://github.com/marinatedconcrete/config/commit/c914bf5ceef886437e2840c0f7d807063ac33fe2))
* **package:** update unifi ([39e8188](https://github.com/marinatedconcrete/config/commit/39e818881fee402b71f89ebf946ce32d6bc88371))

## [1.1.10](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.9...kustomize-unifi-network-application@v1.1.10) (2025-05-15)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:9.1.120 docker digest to 948db51 ([7938da5](https://github.com/marinatedconcrete/config/commit/7938da556d051853169f21556af4087631e64195))
* **package:** update mongo:7.0.20 docker digest to 30e5dc2 ([c914bf5](https://github.com/marinatedconcrete/config/commit/c914bf5ceef886437e2840c0f7d807063ac33fe2))

## [1.1.9](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.8...kustomize-unifi-network-application@v1.1.9) (2025-05-07)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application docker tag to v9.1.120 ([59c92c5](https://github.com/marinatedconcrete/config/commit/59c92c59310a505862927d7513612cf84c0c1263))
* **package:** update mongo:7.0.20 docker digest to 01a0a34 ([73d3aab](https://github.com/marinatedconcrete/config/commit/73d3aab53278701384d9dbd65e9f984105ba9d73))

## [1.1.8](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.7...kustomize-unifi-network-application@v1.1.8) (2025-05-04)


### Other Changes

* **package:** update mongo docker tag to v7.0.20 ([f93304a](https://github.com/marinatedconcrete/config/commit/f93304a530d222952aaf4387556e652bda741c6e))

## [1.1.7](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.6...kustomize-unifi-network-application@v1.1.7) (2025-04-23)


### Bug Fixes

* handle syntax change for volume claim templates ([#338](https://github.com/marinatedconcrete/config/issues/338)) ([e5c9899](https://github.com/marinatedconcrete/config/commit/e5c9899e2ea20911fea8387091dc7fb38ef72e9c))


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:9.0.114 docker digest to 08c141d ([712c11d](https://github.com/marinatedconcrete/config/commit/712c11d8d7c509b8ef6022c94edeafdc7abf34a7))

## [1.1.6](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.5...kustomize-unifi-network-application@v1.1.6) (2025-04-20)


### Other Changes

* **package:** update mongo docker tag to v7.0.19 ([7d4c814](https://github.com/marinatedconcrete/config/commit/7d4c81410c65292e6c000928f0312098cca6accc))
* **package:** update mongo:7.0.19 docker digest to e5aa36b ([e995f8c](https://github.com/marinatedconcrete/config/commit/e995f8c63ee507f7bb4251ad2178271678c2e2ee))

## [1.1.5](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.4...kustomize-unifi-network-application@v1.1.5) (2025-04-17)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:9.0.114 docker digest to 1cb168e ([924ecfd](https://github.com/marinatedconcrete/config/commit/924ecfd455920f3c90c93937c342870b919a3a83))

## [1.1.4](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.3...kustomize-unifi-network-application@v1.1.4) (2025-04-15)


### Other Changes

* **package:** update lscr.io/linuxserver/unifi-network-application:9.0.114 docker digest to 5018f4c ([dbaec13](https://github.com/marinatedconcrete/config/commit/dbaec13a8b629b1fb0d3d4749f04a74f34eb68c4))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.0.114 docker digest to d673e01 ([0805204](https://github.com/marinatedconcrete/config/commit/08052048955d3149dcc674db58a50fb596ba2cf8))
* **package:** update mongo docker tag to v7.0.18 ([4920f41](https://github.com/marinatedconcrete/config/commit/4920f4126b8cb2da148f2a5ab663d5f17f070d80))
* **package:** update mongo:7.0.18 docker digest to 549107a ([8e5eb84](https://github.com/marinatedconcrete/config/commit/8e5eb84b572726a19b2a399dc713ab4c1f677e29))
* **package:** update mongo:7.0.18 docker digest to 549107a ([3ec8b3f](https://github.com/marinatedconcrete/config/commit/3ec8b3fedfbd48c9537a6d46ae11c0a75981c78e))
* **package:** update mongo:7.0.18 docker digest to 8c30f14 ([04de92b](https://github.com/marinatedconcrete/config/commit/04de92b95f5827312b9da82f79535b4317368496))

## [1.1.3](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.2...kustomize-unifi-network-application@v1.1.3) (2025-03-21)


### Other Changes

* **package:** update busybox:1.37.0 docker digest to 37f7b37 ([7f7f02a](https://github.com/marinatedconcrete/config/commit/7f7f02ab63151cc63fca06d885c5dc19ee818409))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.0.114 docker digest to 79adf36 ([a67c77c](https://github.com/marinatedconcrete/config/commit/a67c77c2c00849c4fb9644a5b0cae5222c053764))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.0.114 docker digest to b03a7bb ([814e420](https://github.com/marinatedconcrete/config/commit/814e42017e9a2c7aa4f51b5e235125c295bfb493))
* **package:** update mongo:7.0.17 docker digest to ac9e83c ([740b726](https://github.com/marinatedconcrete/config/commit/740b726f1bc6fd18606cea40a3970ccdef30ae29))

## [1.1.2](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.1...kustomize-unifi-network-application@v1.1.2) (2025-03-03)


### Documentation Updates

* Add and Standardize Badging ([#278](https://github.com/marinatedconcrete/config/issues/278)) ([9f21755](https://github.com/marinatedconcrete/config/commit/9f21755bdeaa287887215ca76586aa070d17656e))


### Other Changes

* **package:** update busybox:1.37.0 docker digest to 498a000 ([0b55ce9](https://github.com/marinatedconcrete/config/commit/0b55ce976682d79d8d8910b26197ebb2217bef9e))
* **package:** update lscr.io/linuxserver/unifi-network-application:9.0.114 docker digest to 0b126fc ([177a7b5](https://github.com/marinatedconcrete/config/commit/177a7b5a2db608e15c1f974150df43e6b4363f08))
* **package:** update mongo docker tag to v7.0.17 ([#289](https://github.com/marinatedconcrete/config/issues/289)) ([159c928](https://github.com/marinatedconcrete/config/commit/159c92887139ba4d7bdbf337c236115cb6af14fd))

## [1.1.1](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.1.0...kustomize-unifi-network-application@v1.1.1) (2025-02-15)


### Other Changes

* **package:** update unifi ([cd81daf](https://github.com/marinatedconcrete/config/commit/cd81daf7c3ee6113fe06c65d85f3f0b6c94099bb))

## [1.1.0](https://github.com/marinatedconcrete/config/compare/kustomize-unifi-network-application@v1.0.0...kustomize-unifi-network-application@v1.1.0) (2025-02-12)


### Features

* add the ability to have local storage provisioning in tests ([8b1f0af](https://github.com/marinatedconcrete/config/commit/8b1f0af12afb544e5d824d52f14a623239833bbe))


### Documentation Updates

* fix formatting due to missing end of code block ([52c028e](https://github.com/marinatedconcrete/config/commit/52c028ebf345f65d8a178fe3a8873cb30d36b710))
* improve/correct example usage ([8a4292a](https://github.com/marinatedconcrete/config/commit/8a4292a5927f102a1bfe89d0a6898446da8e3d62))
* show how to get a released, versioned component ([4157cb5](https://github.com/marinatedconcrete/config/commit/4157cb5c854b2d1cc3ba833b8392cc96ce6b0330))


### Other Changes

* **deps:** pin all used containers for unifi component ([8b1f0af](https://github.com/marinatedconcrete/config/commit/8b1f0af12afb544e5d824d52f14a623239833bbe))
