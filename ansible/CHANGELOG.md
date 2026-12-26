# Changelog

## [3.1.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v3.0.0...ansible-collection@v3.1.0) (2026-12-26)


### Features

* **package:** update dependency ansible to v15.1.0 ([#1263](https://github.com/marinatedconcrete/config/issues/1263)) ([8788176](https://github.com/marinatedconcrete/config/commit/8788176d4be09edc4954dc0251b930e444159181))


### Documentation Updates

* **ansible:** fill the empty sections of the longhorn role README ([#1347](https://github.com/marinatedconcrete/config/issues/1347)) ([8ad4a25](https://github.com/marinatedconcrete/config/commit/8ad4a250562dac68c847358aeb84b7db0454a64e))
* **ansible:** point the minikube_test README version at defaults/main.yml ([#1279](https://github.com/marinatedconcrete/config/issues/1279)) ([e4d7039](https://github.com/marinatedconcrete/config/commit/e4d703923c240497e430de3dff60a0994e08855e))


### Other Changes

* **package:** update dependency kubernetes/kubernetes to v1.37.3 ([#1265](https://github.com/marinatedconcrete/config/issues/1265)) ([6188c12](https://github.com/marinatedconcrete/config/commit/6188c1240e612747e5a1c79284edc9c453569f7b))
* **package:** update dependency kubernetes/kubernetes to v1.37.4 ([3a4139c](https://github.com/marinatedconcrete/config/commit/3a4139ce833babc85cf8867863f8d2bced7cfcfd))

## [3.0.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v2.0.0...ansible-collection@v3.0.0) (2026-11-29)


### ⚠ BREAKING CHANGES

* **ansible:** the `minikube_test` role reads `<test_dir>/metadata.yml`, and the file is required. The variables `minikube_test__enable_local_path_storage`, `minikube_test__enable_user_namespaces`, `minikube_test__minikube_nodes`, and `minikube_test__server_side_apply` are gone; set them under the `test` key of the file. The role names the Minikube profile after the test directory and ignores `kubernetes_core_k8s__context`; use `minikube_test__context` and `minikube_test__namespace`. The collection needs the `ansible.utils` collection and the `jsonschema` Python package.

### Features

* **ansible:** read the test settings from metadata.yml in the test directory ([#1216](https://github.com/marinatedconcrete/config/issues/1216)) ([5a218e7](https://github.com/marinatedconcrete/config/commit/5a218e767cf988263f2d49ca1754606120faf69e))
* prepare the checks for components that hold a Forgejo runner Worker ([#1209](https://github.com/marinatedconcrete/config/issues/1209)) ([90b141c](https://github.com/marinatedconcrete/config/commit/90b141c542add9fac0113b1c4f3da668d954df3f))


### Bug Fixes

* **ansible:** correct collection metadata, packaging, and minikube nodes ([#1122](https://github.com/marinatedconcrete/config/issues/1122)) ([73f346b](https://github.com/marinatedconcrete/config/commit/73f346b07c17821269601dde9cf6755d12e5bb20))
* **ansible:** stop and delete the profile that minikube_test starts ([#1137](https://github.com/marinatedconcrete/config/issues/1137)) ([902fd4d](https://github.com/marinatedconcrete/config/commit/902fd4df6e2f8eae15bf36faed99c2ca625abf04))


### Other Changes

* **package:** update dependency ansible-lint to v26.11.1 ([bbe3555](https://github.com/marinatedconcrete/config/commit/bbe3555550fa466b6ae19bcac48b2bc607ef9716))
* **prettier:** format nested files with Prettier ([#1108](https://github.com/marinatedconcrete/config/issues/1108)) ([c6b6286](https://github.com/marinatedconcrete/config/commit/c6b6286db17cf2ab50a72158933351b8859fc4d9)), closes [#1086](https://github.com/marinatedconcrete/config/issues/1086)

## [2.0.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.6.1...ansible-collection@v2.0.0) (2026-11-22)


### ⚠ BREAKING CHANGES

* **package:** update dependency ansible to v15 ([#1052](https://github.com/marinatedconcrete/config/issues/1052))
* **factorio:** the pod runs in a user namespace.  Each node must support user namespaces, or the pod does not start.  A consumer that sets `hostUsers: false` in a patch can remove that patch.

### Features

* **factorio:** meet the restricted pod security standard ([#1027](https://github.com/marinatedconcrete/config/issues/1027)) ([ac44fe3](https://github.com/marinatedconcrete/config/commit/ac44fe39ee1319d68de18534af8a6b74c0666231))
* **package:** update dependency ansible to v15 ([#1052](https://github.com/marinatedconcrete/config/issues/1052)) ([9cc8e0f](https://github.com/marinatedconcrete/config/commit/9cc8e0f41438205004a4c1324d71d12a2cd1d64c))


### Bug Fixes

* **ansible:** ship the license file with the collection ([c305050](https://github.com/marinatedconcrete/config/commit/c3050508fde707806859504d48440bbeff8f6b72))


### Other Changes

* **package:** update dependency kubernetes to v37.0.2 ([#1021](https://github.com/marinatedconcrete/config/issues/1021)) ([5952766](https://github.com/marinatedconcrete/config/commit/5952766d4d7d5b663f975add2f7737461def870c))
* **package:** update dependency kubernetes to v37.0.3 ([25fbfdc](https://github.com/marinatedconcrete/config/commit/25fbfdc6b566b5abe900a6194bf235e819548414))
* **package:** update dependency kubernetes/kubernetes to v1.37.2 ([de0581c](https://github.com/marinatedconcrete/config/commit/de0581ce346a5662e0e590c2ff408440ffce0b0b))

## [1.6.1](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.6.0...ansible-collection@v1.6.1) (2026-11-07)


### Other Changes

* **package:** update dependency ansible to v14.6.0 ([#981](https://github.com/marinatedconcrete/config/issues/981)) ([e8cf421](https://github.com/marinatedconcrete/config/commit/e8cf421dd3071c937b826c7be943bf58bf4fbc08))
* **package:** update dependency ansible-lint to v26.11.0 ([#985](https://github.com/marinatedconcrete/config/issues/985)) ([8ee8c1e](https://github.com/marinatedconcrete/config/commit/8ee8c1eca7c78803579aa214982ba823c7f10c78))

## [1.6.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.5.1...ansible-collection@v1.6.0) (2026-10-25)


### Features

* **package:** Update dependency kubernetes/kubernetes ([#940](https://github.com/marinatedconcrete/config/issues/940)) ([527db27](https://github.com/marinatedconcrete/config/commit/527db27714977f705ef6b186be947c158051fb74))

## [1.5.1](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.5.0...ansible-collection@v1.5.1) (2026-10-25)


### Other Changes

* **package:** update dependency kubernetes to v37 ([#925](https://github.com/marinatedconcrete/config/issues/925)) ([e9a45e4](https://github.com/marinatedconcrete/config/commit/e9a45e404f139e30557e4c801e94d3b659430733))

## [1.5.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.7...ansible-collection@v1.5.0) (2026-10-17)


### Features

* **package:** Update dependency kubernetes/kubernetes to v1.37.0 ([#890](https://github.com/marinatedconcrete/config/issues/890)) ([fe756cf](https://github.com/marinatedconcrete/config/commit/fe756cf9b9d17ddd3616da8bd28b091e5f2fe127))


### Documentation Updates

* require ASD-STE100 for documentation and comments ([#872](https://github.com/marinatedconcrete/config/issues/872)) ([afaf6fd](https://github.com/marinatedconcrete/config/commit/afaf6fd9c5a619b1a899fb089a7719b3db4791f8))


### Other Changes

* **package:** update dependency ansible to v14.5.0 ([#891](https://github.com/marinatedconcrete/config/issues/891)) ([e1d8add](https://github.com/marinatedconcrete/config/commit/e1d8add9e8bc63ebbba21fc8f2402473236ae882))
* **package:** update dependency ansible-lint to v26.10.1 ([#912](https://github.com/marinatedconcrete/config/issues/912)) ([a748886](https://github.com/marinatedconcrete/config/commit/a7488862636d26cb759464f5fa088b643c41ab5d))

## [1.4.7](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.6...ansible-collection@v1.4.7) (2026-08-28)


### Other Changes

* **package:** update dependency ansible-lint to v26.8.0 ([#852](https://github.com/marinatedconcrete/config/issues/852)) ([e2af29e](https://github.com/marinatedconcrete/config/commit/e2af29e019275b9820c910949bdb939bf9e9983d))

## [1.4.6](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.5...ansible-collection@v1.4.6) (2026-08-27)


### Other Changes

* **package:** update dependency ansible to v14.3.1 ([#848](https://github.com/marinatedconcrete/config/issues/848)) ([3a266b5](https://github.com/marinatedconcrete/config/commit/3a266b55f3d61dfd2c782675b4c4a27d7e44d6cc))

## [1.4.5](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.4...ansible-collection@v1.4.5) (2026-08-06)


### Other Changes

* **package:** update dependency ansible to v14.2.0 ([#830](https://github.com/marinatedconcrete/config/issues/830)) ([9ac68d8](https://github.com/marinatedconcrete/config/commit/9ac68d8084c9b52aa075299fc1e27199e731cb8d))
* **package:** update dependency ansible-lint to v26.6.0 ([#800](https://github.com/marinatedconcrete/config/issues/800)) ([238b769](https://github.com/marinatedconcrete/config/commit/238b769b78e12d8d8b13b36242ee35f7e69ba09d))
* **package:** update dependency kubernetes to v36.0.3 ([#826](https://github.com/marinatedconcrete/config/issues/826)) ([aff90ec](https://github.com/marinatedconcrete/config/commit/aff90ec257db093313e811e3595d76d37ecdd064))
* **package:** update dependency kubernetes/kubernetes to v1.36.2 ([452d5ae](https://github.com/marinatedconcrete/config/commit/452d5aed36f8666f3b828eb57ae96aff0d7de982))

## [1.4.4](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.3...ansible-collection@v1.4.4) (2026-06-20)


### Other Changes

* **package:** update dependency ansible to v14 ([#759](https://github.com/marinatedconcrete/config/issues/759)) ([daf53da](https://github.com/marinatedconcrete/config/commit/daf53daaf6d3f371535023dae1bf62184caacc8d))
* **package:** update dependency ansible to v14.1.0 ([#779](https://github.com/marinatedconcrete/config/issues/779)) ([423329a](https://github.com/marinatedconcrete/config/commit/423329a611fd72cfbab463135a34173d260756f3))

## [1.4.3](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.2...ansible-collection@v1.4.3) (2026-06-08)


### Other Changes

* **package:** update dependency kubernetes to v36.0.2 ([ed30b5e](https://github.com/marinatedconcrete/config/commit/ed30b5e19140013553a1aa4c458720c4fbf4961c))

## [1.4.2](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.1...ansible-collection@v1.4.2) (2026-06-02)


### Other Changes

* **package:** update dependency ansible to v13.7.0 ([#726](https://github.com/marinatedconcrete/config/issues/726)) ([b0c04c1](https://github.com/marinatedconcrete/config/commit/b0c04c1da3dddfbd4567e649add7f67f851d468f))
* **package:** update dependency kubernetes to v36 ([#730](https://github.com/marinatedconcrete/config/issues/730)) ([bd9aa2d](https://github.com/marinatedconcrete/config/commit/bd9aa2d502cb591afdec721bb667a019ed11426c))
* **package:** update dependency kubernetes to v36.0.1 ([03b0652](https://github.com/marinatedconcrete/config/commit/03b0652baf6b2898f9bee1e6988ca0711dc5ae09))
* **package:** update dependency kubernetes/kubernetes to v1.36.1 ([be506a4](https://github.com/marinatedconcrete/config/commit/be506a4ca487f95cdc2481cc0ee92d0a79eb27d5))

## [1.4.1](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.4.0...ansible-collection@v1.4.1) (2026-05-21)


### Bug Fixes

* **longhorn_allow_encrypted_trim:** cryptsetup on fedora wants the path after /dev/mapper ([#731](https://github.com/marinatedconcrete/config/issues/731)) ([5cc4e4e](https://github.com/marinatedconcrete/config/commit/5cc4e4ed377dcb9a7ae4ccb20427a91197fa6421))

## [1.4.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.3.4...ansible-collection@v1.4.0) (2026-05-14)


### Features

* **package:** Update dependency kubernetes/kubernetes to v1.36.0 ([#707](https://github.com/marinatedconcrete/config/issues/707)) ([3690dfd](https://github.com/marinatedconcrete/config/commit/3690dfd895ec272e96550b22c6f64fd55c4e56a2))

## [1.3.4](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.3.3...ansible-collection@v1.3.4) (2026-05-05)


### Other Changes

* **package:** update dependency kubernetes/kubernetes to v1.35.4 ([313f3ef](https://github.com/marinatedconcrete/config/commit/313f3efe6976e047771feb54fdd502f1c395cfaa))

## [1.3.3](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.3.2...ansible-collection@v1.3.3) (2026-04-24)


### Other Changes

* **package:** update dependency ansible-lint to v26.4.0 ([#669](https://github.com/marinatedconcrete/config/issues/669)) ([99de294](https://github.com/marinatedconcrete/config/commit/99de294c8d807b6719676f4ccbb49f8ee7567549))

## [1.3.2](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.3.1...ansible-collection@v1.3.2) (2026-04-22)


### Other Changes

* **package:** update dependency ansible to v13.5.0 ([#666](https://github.com/marinatedconcrete/config/issues/666)) ([2d06685](https://github.com/marinatedconcrete/config/commit/2d06685de03244906b26c11385eda083c8b15e76))
* **package:** update dependency kubernetes/kubernetes to v1.35.3 ([b33f045](https://github.com/marinatedconcrete/config/commit/b33f04511fce458293a874910953c0b78cd9cd99))

## [1.3.1](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.3.0...ansible-collection@v1.3.1) (2026-03-15)


### Other Changes

* **package:** update dependency kubernetes/kubernetes to v1.35.2 ([33122db](https://github.com/marinatedconcrete/config/commit/33122db5601e4134b981725032c94b1c2ce841cb))

## [1.3.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.2.1...ansible-collection@v1.3.0) (2026-03-15)


### Features

* add paperless startup probe ([#652](https://github.com/marinatedconcrete/config/issues/652)) ([1498464](https://github.com/marinatedconcrete/config/commit/1498464bbc489eb2f640ca50acc416f6637348c5))


### Other Changes

* **package:** update dependency ansible to v13.4.0 ([#644](https://github.com/marinatedconcrete/config/issues/644)) ([33e57e2](https://github.com/marinatedconcrete/config/commit/33e57e2bff6babd0b2c211fd37eda647fc71adca))
* **package:** update dependency kubernetes to v35 ([#620](https://github.com/marinatedconcrete/config/issues/620)) ([7aa96d4](https://github.com/marinatedconcrete/config/commit/7aa96d4ee205dc7846f0576bcfbdcd44fb1850d2))

## [1.2.1](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.2.0...ansible-collection@v1.2.1) (2026-03-08)


### Other Changes

* **package:** update dependency ansible to v13.3.0 ([#629](https://github.com/marinatedconcrete/config/issues/629)) ([c191889](https://github.com/marinatedconcrete/config/commit/c1918893d071c5815a64af418d4a805f30beb32c))
* **package:** update dependency ansible-lint to v26 ([#616](https://github.com/marinatedconcrete/config/issues/616)) ([9b2c46d](https://github.com/marinatedconcrete/config/commit/9b2c46d10e6b44be051d4b8e02ab7a73744bd73f))
* **package:** update dependency ansible-lint to v26.2.0 ([#646](https://github.com/marinatedconcrete/config/issues/646)) ([9c64e0b](https://github.com/marinatedconcrete/config/commit/9c64e0b339a97b33cd288879d3920097536ed4ad))
* **package:** update dependency ansible-lint to v26.3.0 ([#649](https://github.com/marinatedconcrete/config/issues/649)) ([9fbdd23](https://github.com/marinatedconcrete/config/commit/9fbdd23aff26e431f8ef5208f4a2de9326e4a912))
* **package:** update dependency kubernetes/kubernetes to v1.35.1 ([#643](https://github.com/marinatedconcrete/config/issues/643)) ([161ea93](https://github.com/marinatedconcrete/config/commit/161ea933dfe5bcae5804169a4bd9c4837973a25a))

## [1.2.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.1.2...ansible-collection@v1.2.0) (2026-01-12)


### Features

* **package:** Update dependency kubernetes/kubernetes to v1.35.0 ([#615](https://github.com/marinatedconcrete/config/issues/615)) ([09b0695](https://github.com/marinatedconcrete/config/commit/09b0695d331dc9899ab4e050860ba4ea3c83fefb))


### Other Changes

* **package:** update dependency ansible to v13.2.0 ([#604](https://github.com/marinatedconcrete/config/issues/604)) ([b36d950](https://github.com/marinatedconcrete/config/commit/b36d95035700d556d8ca89e3206a7ebea62e4227))
* **package:** update dependency ansible-lint to v25.12.2 ([9fc61e6](https://github.com/marinatedconcrete/config/commit/9fc61e689cf475f0dfb6b9f0c13d756831bb1aaf))
* **package:** update dependency kubernetes/kubernetes to v1.34.3 ([a965d12](https://github.com/marinatedconcrete/config/commit/a965d12ebdc350e266885945cd8caa9c1afb88a1))

## [1.1.2](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.1.1...ansible-collection@v1.1.2) (2025-12-13)


### Other Changes

* **package:** update dependency ansible to v13.1.0 ([#582](https://github.com/marinatedconcrete/config/issues/582)) ([e25cc59](https://github.com/marinatedconcrete/config/commit/e25cc593ca366c361604ec4e8e203b25556b8e2a))
* **package:** update dependency ansible-lint to v25.12.1 ([0f15b5c](https://github.com/marinatedconcrete/config/commit/0f15b5c76079fd9b7c2447483ae8699d84930190))

## [1.1.1](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.1.0...ansible-collection@v1.1.1) (2025-12-03)


### Other Changes

* **package:** update dependency ansible to v12.1.0 ([#517](https://github.com/marinatedconcrete/config/issues/517)) ([ece5d12](https://github.com/marinatedconcrete/config/commit/ece5d12e56318055f860d09adaa717939a045cbe))
* **package:** update dependency ansible to v12.2.0 ([#535](https://github.com/marinatedconcrete/config/issues/535)) ([827e5b6](https://github.com/marinatedconcrete/config/commit/827e5b613797b2f7ae8ec64de2ccd855cb71ac3d))
* **package:** update dependency ansible to v13 ([#543](https://github.com/marinatedconcrete/config/issues/543)) ([50f3261](https://github.com/marinatedconcrete/config/commit/50f3261159dd775927301d0f3dea7a12676bdc05))
* **package:** update dependency ansible-core to v2.19.3 ([9cbc815](https://github.com/marinatedconcrete/config/commit/9cbc8152deae0205ead58c53861e8745ef291514))
* **package:** update dependency ansible-lint to v25.11.0 ([#538](https://github.com/marinatedconcrete/config/issues/538)) ([c350dae](https://github.com/marinatedconcrete/config/commit/c350dae67856180e2c04f85a1b517617d3bf0a2a))
* **package:** update dependency ansible-lint to v25.11.1 ([231bf4c](https://github.com/marinatedconcrete/config/commit/231bf4c3779a34aae160ac373f701c6705083bbd))
* **package:** update dependency ansible-lint to v25.12.0 ([#553](https://github.com/marinatedconcrete/config/issues/553)) ([4b4fd73](https://github.com/marinatedconcrete/config/commit/4b4fd73775bf19113797ace839bcbdba74a89d3f))
* **package:** update dependency ansible-lint to v25.9.2 ([014fbcc](https://github.com/marinatedconcrete/config/commit/014fbcc560a84881aa89bbfb46b448bbd61e0b83))
* **package:** update dependency kubernetes/kubernetes to v1.34.1 ([#522](https://github.com/marinatedconcrete/config/issues/522)) ([286108b](https://github.com/marinatedconcrete/config/commit/286108b38ddfa8171fb3b818a6d946eb567cfc58))
* **package:** update dependency kubernetes/kubernetes to v1.34.2 ([b8019ba](https://github.com/marinatedconcrete/config/commit/b8019ba65e125db1ca638fd402774f12c9be2179))

## [1.1.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.0.4...ansible-collection@v1.1.0) (2025-10-05)


### Features

* include a new role to allow encrypted trim ([#515](https://github.com/marinatedconcrete/config/issues/515)) ([011eae3](https://github.com/marinatedconcrete/config/commit/011eae30e5706326ad1bd9e4b8d106408fd42540))

## [1.0.4](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.0.3...ansible-collection@v1.0.4) (2025-10-05)


### Bug Fixes

* do not specify the exact version of kubernetes for minikube ([2231112](https://github.com/marinatedconcrete/config/commit/2231112296544ccf86674ddb6b76a5df3234c189))


### Other Changes

* **package:** update dependency ansible to v11.7.0 ([#417](https://github.com/marinatedconcrete/config/issues/417)) ([6875eea](https://github.com/marinatedconcrete/config/commit/6875eeacca13e0870e8a4d3ef15920779bc9b419))
* **package:** update dependency ansible to v11.8.0 ([#442](https://github.com/marinatedconcrete/config/issues/442)) ([6c928dd](https://github.com/marinatedconcrete/config/commit/6c928dd35c7437bb0c66ccae25db8f431808cf9c))
* **package:** update dependency ansible to v11.9.0 ([#464](https://github.com/marinatedconcrete/config/issues/464)) ([901f15a](https://github.com/marinatedconcrete/config/commit/901f15a567b7aceb1e98d7d7e0bcf26b7c2d1e32))
* **package:** update dependency ansible to v12 ([#494](https://github.com/marinatedconcrete/config/issues/494)) ([97e1c84](https://github.com/marinatedconcrete/config/commit/97e1c84d282e834919cd961284bc75fe3cad4f11))
* **package:** update dependency ansible-core to v2.18.7 ([bc23426](https://github.com/marinatedconcrete/config/commit/bc234268cb7f31616a9fde9c0cf6281b9f8ee474))
* **package:** update dependency ansible-core to v2.19.1 ([#446](https://github.com/marinatedconcrete/config/issues/446)) ([e722947](https://github.com/marinatedconcrete/config/commit/e722947e000be9bcf58b25bbe948924123cb94eb))
* **package:** update dependency ansible-core to v2.19.2 ([#497](https://github.com/marinatedconcrete/config/issues/497)) ([b326db4](https://github.com/marinatedconcrete/config/commit/b326db4f604db19d7960831ecfba379608347516))
* **package:** update dependency ansible-lint to v25.6.1 ([#418](https://github.com/marinatedconcrete/config/issues/418)) ([1dd1dca](https://github.com/marinatedconcrete/config/commit/1dd1dca8737434c72f1c85fcf0791f19a79af033))
* **package:** update dependency ansible-lint to v25.7.0 ([#452](https://github.com/marinatedconcrete/config/issues/452)) ([1ddb9ea](https://github.com/marinatedconcrete/config/commit/1ddb9eac31928a1c300ff1e832e2dcce34ef6b78))
* **package:** update dependency ansible-lint to v25.8.1 ([#468](https://github.com/marinatedconcrete/config/issues/468)) ([3070527](https://github.com/marinatedconcrete/config/commit/3070527bbf42c02b3f5b9b7eeff87dceb54eeb03))
* **package:** update dependency ansible-lint to v25.8.2 ([d861195](https://github.com/marinatedconcrete/config/commit/d8611959a95252f1bd864dd8067d0fd26ddb5ada))
* **package:** update dependency ansible-lint to v25.9.0 ([#499](https://github.com/marinatedconcrete/config/issues/499)) ([fdbc11a](https://github.com/marinatedconcrete/config/commit/fdbc11aa66694ecc0ed9d8561661a26a3fd39a8e))
* **package:** update dependency ansible-lint to v25.9.1 ([005c28d](https://github.com/marinatedconcrete/config/commit/005c28de3fa8330e0d027d9385d7d1aab240db77))
* **package:** update dependency kubernetes to v33 ([#413](https://github.com/marinatedconcrete/config/issues/413)) ([7ef52e6](https://github.com/marinatedconcrete/config/commit/7ef52e6385fbd030ee0ac34f3297f56c3b18fdce))
* **package:** update dependency kubernetes to v34 ([#506](https://github.com/marinatedconcrete/config/issues/506)) ([8f38920](https://github.com/marinatedconcrete/config/commit/8f3892072ff3150b230323d514e8a7d8cfc38265))
* **package:** update dependency kubernetes/kubernetes to v1.33.3 ([7f77604](https://github.com/marinatedconcrete/config/commit/7f776045dc93098ee1473379caec4b3a4e08058f))
* **package:** update dependency kubernetes/kubernetes to v1.33.4 ([d426b9e](https://github.com/marinatedconcrete/config/commit/d426b9e3265417d1109999ab9eae1a3e01cc4a51))
* **package:** update dependency kubernetes/kubernetes to v1.34.1 ([#478](https://github.com/marinatedconcrete/config/issues/478)) ([29589db](https://github.com/marinatedconcrete/config/commit/29589db88f1636a2d79f81f340743ccaceaab0e7))

## [1.0.3](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.0.2...ansible-collection@v1.0.3) (2025-07-02)


### Other Changes

* **package:** update dependency ansible to v11.6.0 ([#395](https://github.com/marinatedconcrete/config/issues/395)) ([42ebe81](https://github.com/marinatedconcrete/config/commit/42ebe814890a44a4681b2b96b98c0f68fa1893bc))
* **package:** update dependency ansible-core to v2.18.6 ([39afeb3](https://github.com/marinatedconcrete/config/commit/39afeb3040199f19ba0abf7f0866c342a5579770))
* **package:** update dependency ansible-lint to v25.5.0 ([#397](https://github.com/marinatedconcrete/config/issues/397)) ([b696697](https://github.com/marinatedconcrete/config/commit/b696697d5b2284b19fa62678c89700fcadf035da))
* **package:** update dependency kubernetes/kubernetes to v1.33.1 ([6fdc7e2](https://github.com/marinatedconcrete/config/commit/6fdc7e286fec718bc44855daabd4fb1e6b06cf70))
* **package:** update dependency kubernetes/kubernetes to v1.33.2 ([11d0742](https://github.com/marinatedconcrete/config/commit/11d07426658211e77eacdb5970fa35bf5435637b))

## [1.0.2](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.0.1...ansible-collection@v1.0.2) (2025-05-07)


### Other Changes

* **package:** update dependency ansible to v11.5.0 ([#345](https://github.com/marinatedconcrete/config/issues/345)) ([3c4189b](https://github.com/marinatedconcrete/config/commit/3c4189b6e08ee6944123aa60be883be79287c6e5))

## [1.0.1](https://github.com/marinatedconcrete/config/compare/ansible-collection@v1.0.0...ansible-collection@v1.0.1) (2025-04-30)


### Bug Fixes

* Make sure ansible test runner picks up k8s updates ([#316](https://github.com/marinatedconcrete/config/issues/316)) ([87327cf](https://github.com/marinatedconcrete/config/commit/87327cfc32b75674d1abd4c925232084c4c43cc1))


### Other Changes

* **package:** update dependency ansible to v11.4.0 ([#305](https://github.com/marinatedconcrete/config/issues/305)) ([0824b6b](https://github.com/marinatedconcrete/config/commit/0824b6b088ade4ef99cb8e22c3c671d99bf2af17))
* **package:** update dependency ansible-core to v2.18.4 ([6f6ed35](https://github.com/marinatedconcrete/config/commit/6f6ed355ff585387cfc1086df013c47e89b64f11))
* **package:** update dependency ansible-core to v2.18.5 ([29d5a38](https://github.com/marinatedconcrete/config/commit/29d5a3854e74366305feda8316b17c7deefc9165))
* **package:** update dependency ansible-lint to v25.2.0 ([#308](https://github.com/marinatedconcrete/config/issues/308)) ([dbdef00](https://github.com/marinatedconcrete/config/commit/dbdef00aaf09647be2a2d2e4a58674d613228e64))
* **package:** update dependency ansible-lint to v25.2.1 ([a06a7f7](https://github.com/marinatedconcrete/config/commit/a06a7f702480dadacc04ca596f697ec913300559))
* **package:** update dependency ansible-lint to v25.4.0 ([#359](https://github.com/marinatedconcrete/config/issues/359)) ([9c9ff51](https://github.com/marinatedconcrete/config/commit/9c9ff51abab5f2bf06c8d54d0e9da99fe666c0aa))
* **package:** update dependency kubernetes/kubernetes to v1.33.0 ([#349](https://github.com/marinatedconcrete/config/issues/349)) ([b114364](https://github.com/marinatedconcrete/config/commit/b1143645c052fb7280af35152836e8bfd81d2d49))

## [1.0.0](https://github.com/marinatedconcrete/config/compare/ansible-collection@v0.1.0...ansible-collection@v1.0.0) (2025-03-03)


### ⚠ BREAKING CHANGES

* remove dead zsh role/bundle code
* remove `kustomization_test` play

### Features

* add the ability to have local storage provisioning in tests ([8b1f0af](https://github.com/marinatedconcrete/config/commit/8b1f0af12afb544e5d824d52f14a623239833bbe))
* remove `kustomization_test` play ([cf4b285](https://github.com/marinatedconcrete/config/commit/cf4b285433f67936e3997cbeee03dd2d4077a284))
* remove dead zsh role/bundle code ([f52a15a](https://github.com/marinatedconcrete/config/commit/f52a15af2c5cfa37c1a912485a5cb1a2cc46bebb)), closes [#251](https://github.com/marinatedconcrete/config/issues/251)


### Other Changes

* **deps:** pin all used containers for unifi component ([8b1f0af](https://github.com/marinatedconcrete/config/commit/8b1f0af12afb544e5d824d52f14a623239833bbe))
* **format:** cleanup `galaxy.yml` so less gets changed by Release Please ([36cd881](https://github.com/marinatedconcrete/config/commit/36cd881654e2ccd22dacf4e103df56ff24022bee))
* **package:** update dependency ansible to v11.2.0 ([#246](https://github.com/marinatedconcrete/config/issues/246)) ([ee8d8fd](https://github.com/marinatedconcrete/config/commit/ee8d8fd02046696a1db28c7022cef3b9a5e53840))
* **package:** update dependency ansible to v11.3.0 ([#286](https://github.com/marinatedconcrete/config/issues/286)) ([572deac](https://github.com/marinatedconcrete/config/commit/572deac856a00824877bbf95bd25e0c1a4d0e4bb))
* **package:** update dependency ansible-core to v2.18.2 ([#239](https://github.com/marinatedconcrete/config/issues/239)) ([358ce52](https://github.com/marinatedconcrete/config/commit/358ce5253a59268b08415a6d8d7996b539b8e5f1))
* **package:** update dependency ansible-core to v2.18.3 ([d864de5](https://github.com/marinatedconcrete/config/commit/d864de54d58f4c1b66d391eb84375031696f50a4))
* **package:** update dependency ansible-lint to v25.1.3 ([97c2c0c](https://github.com/marinatedconcrete/config/commit/97c2c0ce642773e7db18858791b0b1cab7a45125))
* **package:** update dependency kubernetes to v32 ([#245](https://github.com/marinatedconcrete/config/issues/245)) ([925509c](https://github.com/marinatedconcrete/config/commit/925509c34e35832f60da83f8ee6e7643a699c76f))
* **package:** update dependency kubernetes to v32.0.1 ([a1b66a5](https://github.com/marinatedconcrete/config/commit/a1b66a587afed10485fee9359bf03f27cc411a0c))
* **package:** update python docker tag to v3.13.2 ([f6f9430](https://github.com/marinatedconcrete/config/commit/f6f94303519f34b35a8fa61af234715effc0482c))
