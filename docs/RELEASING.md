# npm release

Tidy는 **@hnode/tidy**라는 공개 npm 패키지로 배포합니다. `tidy` CLI, GNOME 확장 ZIP과 macOS 데스크톱 앱 소스를 포함합니다. 루트 패키지에는 런타임 npm 의존성이 없고, macOS의 명시적 `tidy install` 시 별도 사용자 폴더에 고정 버전의 Electron을 설치합니다. 확장 ZIP과 데스크톱 설치에는 GPL 소스와 라이선스 파일을 포함합니다.

현재 배포 준비 버전은 **0.21.0**이며, GNOME 확장 UUID는 `tidy@hnode`, 내부 버전은 **27**입니다. 기본값은 기존 6개 배치와 같은 순서·크기를 유지합니다. 선택 기능을 켜면 배치 추가·제거·순서 변경, 모니터 인치수와 작업 영역에 따른 자동·수동 개수 조절, 격자 배치 생성·편집을 사용할 수 있습니다. 상단 중앙 인식 범위에서는 화면 맨 위 끝에 포인터를 대도 배치 선택기가 계속 열려 있습니다. 선택기 위쪽 여백에 놓으면 최대화하고, 아래의 배치 칸으로 이동하면 선택기를 다시 여는 과정 없이 배치를 고릅니다. 로그인 직후 자동 활성화는 GNOME의 모듈 읽기가 끝날 때까지 기다려, 초기 상태를 실제 확장 오류로 판단하지 않도록 수정했습니다. GNOME과 macOS가 같은 가장자리 계산을 사용합니다. Mac의 실제 창 조작은 별도로 검증하며, 자동 검사 통과와 구분합니다.

## Prepare

Node.js 18 이상과 시스템 Python/PyGObject, GJS, GTK 4/libadwaita, `glib-compile-schemas`가 필요합니다.

```bash
npm test
npm run check
/usr/bin/python3 -m unittest discover -s tests -p 'test_*.py'
npm run test:package
npm pack --dry-run
npm pack --pack-destination dist
node tests/npm-package-smoke.js dist/hnode-tidy-0.21.0.tgz
sha256sum dist/hnode-tidy-0.21.0.tgz
```

`prepack`이 Node.js로 최신 소스의 확장 ZIP을 다시 빌드합니다. GNOME 배포용 tarball은 `glib-compile-schemas`가 있는 Linux에서 빌드해 컴파일한 스키마까지 검증하세요. macOS에서는 GLib 없이 소스 스키마를 포함한 ZIP을 만들 수 있습니다. 공개 파일은 `package.json`의 `files` 목록으로 제한합니다. `desktop/native/macos.swift`, UI와 공통 `lib/layouts.js`가 포함되는지 확인하세요. 로그, 테스트, `.npmrc`, 캐시, `node_modules`는 포함하지 않습니다. npm 패키지 설치 자체는 데스크톱 설정을 바꾸지 않으며 `postinstall`은 사용하지 않습니다.

패키지 테스트는 임시 npm 전역 경로와 XDG 디렉터리를 사용합니다. 실제 tarball에서 명령을 설치한 뒤 읽기 전용 패키지, 한국어·영어 도움말, 의존성 진단과 설치된 복구 도구 호출을 확인합니다. 데스크톱 작업은 격리된 대역으로 호출을 검사합니다. Python 테스트는 실제 ZIP 설치·설정 복구를 수행하고 Shell 통신만 대체합니다.

창 동작을 바꿨다면 별도 GNOME 세션에서도 확인합니다.

```bash
/usr/bin/python3 scripts/test-shell.py
/usr/bin/python3 scripts/test-shell.py --startup-only
TIDY_TEST_UBUNTU_DOCK=1 /usr/bin/python3 scripts/test-shell.py
```

## Local test before publishing

검증한 로컬 tarball로 현재 사용자의 확장을 업데이트합니다. npm 캐시에서 실행하므로 전역 CLI 버전은 바뀌지 않습니다.

```bash
npm exec --offline --yes --package ./dist/hnode-tidy-0.21.0.tgz -- tidy --version
npm exec --offline --yes --package ./dist/hnode-tidy-0.21.0.tgz -- tidy install
```

GNOME은 이미 읽은 JavaScript를 세션 동안 캐시하므로, 설치 후 **로그아웃하고 다시 로그인**해야 합니다. 설치 도구가 다음 로그인에 버전 27을 자동으로 활성화합니다. 확인할 때는 다음 명령으로 `Version: 27`, `Enabled: Yes`, `State: ACTIVE`를 확인하세요.

```bash
gnome-extensions info tidy@hnode
```

일반 창의 제목 표시줄을 잡고 다음 동작을 확인합니다.

- 상단 중앙에서 선택기를 연 뒤 화면 맨 위 끝까지 올려도 선택기가 계속 열려 있고, 최대화 미리보기가 표시되며 놓으면 최대화됩니다.
- 상단 중앙 끝으로 바로 끌어도 선택기가 열리며, 놓으면 최대화됩니다.
- 맨 위에서 아래로 내려오면 선택기의 닫힘·열림 없이 배치를 바로 고를 수 있고, 배치 칸에 놓으면 해당 칸으로 배치됩니다.
- 좌우 절반 배치와 중앙 밖 상단 최대화가 동작하며, 외장 모니터에서도 같은 결과를 확인합니다.
- 사용자 지정이 기본적으로 꺼져 있고 기존 6개 배치·순서·크기가 유지되는지 확인합니다.
- 배치 구성에서 사용자 지정을 켜고 추가 프리셋·표시 순서·수동 개수·모니터별 자동 개수를 바꿉니다. 격자 배치를 저장·편집하고 실제 창을 각 영역에 놓아 봅니다.
- 사용자 지정을 끄면 원래 6개 배치로 돌아가고, 다시 켰을 때 만든 배치가 보관돼 있는지 확인합니다.

## Publish

`@hnode` 사용자 계정 또는 해당 조직에 패키지를 게시할 권한이 필요합니다. 검증한 tarball을 그대로 게시합니다.

```bash
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
npm publish ./dist/hnode-tidy-0.21.0.tgz --access public --tag latest
npm view @hnode/tidy@0.21.0 version os dist.integrity --json
npm view @hnode/tidy dist-tags --json
```

npm이 요청하는 브라우저 로그인·2FA를 완료하세요. 같은 버전이 이미 게시되었으면 `package.json`의 버전을 올리고 다시 검증합니다. GNOME 런타임 JavaScript가 바뀌면 `metadata.json`의 확장 버전도 올립니다. npm CLI·Python 설치 도구·문서만 바뀌면 Shell 버전을 유지할 수 있습니다.

## Test the published package on Mac

Node.js 22.12 이상과 Xcode Command Line Tools가 필요합니다. 컴파일러가 없다면 `xcode-select --install`로 설치를 완료한 다음 진행하세요. 게시한 버전을 명시해 이전 `latest`나 전역 설치본과 혼동하지 않도록 합니다.

```sh
npx --yes @hnode/tidy@0.21.0 --version
npx --yes @hnode/tidy@0.21.0 doctor
npx --yes @hnode/tidy@0.21.0 install
npx --yes @hnode/tidy@0.21.0 status
```

첫 명령은 `0.21.0`를 출력해야 합니다. **시스템 설정 → 개인정보 보호 및 보안 → 손쉬운 사용**에서 Tidy를 허용하세요. 메뉴 막대에서 Tidy를 종료하고 다음 명령으로 다시 실행하면 새 권한을 적용합니다.

```sh
npx --yes @hnode/tidy@0.21.0 prefs
```

TextEdit나 브라우저 같은 일반 창을 선택한 뒤 확인하세요.

- **Control+Option+←/→/↑/↓**로 절반 배치, **Control+Option+Space**로 선택기 열기, **Control+Option+Enter**로 최대화·이전 크기 복원
- 제목 표시줄을 화면 상단 중앙으로 끌어 배치 선택·취소, 좌우 가장자리 배치
- 외장 모니터가 있다면 같은 방향키 반복과 **Control+Option+N**으로 이동
- 설정의 간격·단축키 변경과 로그인 자동 실행, 다시 로그인한 뒤 동작

업데이트와 제거도 같은 공개 버전으로 확인할 수 있습니다.

```sh
npx --yes @hnode/tidy@0.21.0 update
npx --yes @hnode/tidy@0.21.0 uninstall
```

제거 후 앱과 로그인 자동 실행 등록이 없어지고 설정은 보관돼야 합니다. macOS 기본 타일링과 시스템 단축키는 변경하지 않습니다. 실패 시 `sw_vers`, `uname -m`, `node --version`과 `npx --yes @hnode/tidy@0.21.0 status` 결과를 기록하세요. 설치 실패 시 터미널에 출력된 오류도 함께 확인합니다.

## User commands

```bash
npm install -g @hnode/tidy
tidy install
tidy doctor
tidy prefs
tidy status
```

GNOME에서는 최초 설치·확장 코드 업데이트 후 한 번 다시 로그인합니다. macOS는 설치 후 바로 실행되며 손쉬운 사용 권한을 설정합니다. `npx @hnode/tidy@latest install`도 지원합니다. npm 패키지와 캐시를 삭제해도 설치된 확장·앱은 유지됩니다. macOS판을 게시하기 전에는 실제 Mac에서 창 배치·단축키·자동 실행·업데이트·제거도 검증하세요.

```bash
tidy uninstall
npm uninstall -g @hnode/tidy
```

확장을 먼저 제거해야 변경했던 GNOME 설정과 기존 타일링 확장을 복원할 수 있습니다. npm 패키지만 지우는 명령은 데스크톱 설정을 변경하지 않습니다. CLI가 없어도 README에 나온 설치된 Python 관리 도구로 제거할 수 있습니다.
