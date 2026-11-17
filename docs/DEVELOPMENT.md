# Development

[한국어 안내](../README.md) · [English guide](README.en.md)

Tidy는 GNOME Shell 확장과 Python 관리 도구, macOS용 Electron 앱과 Swift 창 제어 도구로 구성됩니다. GNOME판은 npm 없이 설치할 수 있습니다. 데스크톱 앱 구조와 기능 범위는 [macOS](MACOS.md)를 참고하세요.

## Build and checks

순수 계산 테스트와 JavaScript 구문 검사에는 Node.js가 필요합니다. 스키마 검사와 패키지 생성에는 `glib-compile-schemas`, 설치·복구 테스트에는 시스템 Python의 PyGObject와 GJS가 필요합니다.

```bash
npm test
npm run check
/usr/bin/python3 -m unittest discover -s tests -p 'test_*.py'
/usr/bin/python3 scripts/manage.py build
npm run test:package
```

빌드 결과는 `dist/tidy@hnode.shell-extension.zip`입니다. 런타임 소스, 컴파일한 스키마, 설치·복구 도구와 GPL 라이선스 파일을 포함합니다.

npm 배포 이름은 `@hnode/tidy`이고 실행 파일은 `bin/tidy.js`입니다. `npm pack`은 `prepack`에서 Node.js로 확장 ZIP을 빌드합니다. 이 빌드는 macOS에서도 Python 없이 동작합니다. GLib 컴파일러가 없는 환경에서는 XML 스키마를 포함하고 GNOME 설치 시 컴파일합니다. 사용자 설치 시에는 이 ZIP을 사용하므로 npm 패키지 경로가 읽기 전용이어도 됩니다. 게시 절차와 tarball 검증은 [Releasing](RELEASING.md)을 참고하세요.

`npm test`, `npm run check`, `npm run build`는 Ubuntu와 macOS에서 실행할 수 있습니다. `desktop/core.js`는 GNOME과 같은 배치 및 모니터 계산을 사용하며, `native-bridge.js`는 Swift 실행부와 같은 논리 좌표를 전달합니다. Mac에서 `node scripts/native-smoke.js`로 Swift를 컴파일한 뒤 읽기 전용 프로토콜과 오류 전달을 확인합니다. 손쉬운 사용 권한을 요청하거나 실제 창을 이동하지 않습니다. `.github/workflows/ci.yml`에 OS별 검사를 구성했습니다. 실제 창 제스처·권한·로그인 자동 실행은 각 OS에서 수동 검증해야 합니다.

데스크톱 UI는 `npm ci --prefix desktop --ignore-scripts` 후 `npm run test:desktop-ui`로 검사합니다. 첫 실행에 Electron을 다운로드하며, 별도 임시 프로필에서 실제 Chromium으로 선택기 영역·클릭·Esc·한국어 설정·저장·잘못된 단축키 오류를 확인합니다. 자동 실행과 전역 단축키를 등록하거나 창을 이동하지 않습니다. 현재 Ubuntu 환경의 샌드박스 설치 제한으로 UI 검사에만 `npm run test:desktop-ui -- --no-sandbox`를 사용했습니다. 제품 창의 `sandbox: true`는 유지합니다.

```bash
GSETTINGS_BACKEND=memory GSETTINGS_SCHEMA_DIR="$PWD/schemas" gjs -m tests/lease-smoke.js
/usr/bin/python3 scripts/test-shell.py
/usr/bin/python3 scripts/test-shell.py --startup-only
/usr/bin/python3 scripts/test-shell.py --migration-only
TIDY_TEST_LEGACY_UUID=tidy@hnode.dev /usr/bin/python3 scripts/test-shell.py --migration-only
```

Shell 통합 테스트는 GNOME 50의 `gnome-shell-test-tool`과 가상 모니터를 지원하는 그래픽 환경이 필요합니다. 별도 D-Bus, 런타임 디렉터리, 설정 저장소와 헤드리스 Wayland 세션에서 동작합니다.

`--startup-only`는 테스트용 확장의 모듈 읽기를 지연하고 그 도중 실제 `apply-update`를 실행합니다. 로그인 도구가 GNOME의 오류 내용 없는 임시 `ERROR` 상태를 기다리고, 읽기가 끝난 뒤 활성화와 예약 파일 정리를 완료하는지 확인합니다. 지연 코드는 임시 테스트 ZIP에만 추가합니다.

Ubuntu Dock이 설치된 환경에서는 `TIDY_TEST_UBUNTU_DOCK=1 /usr/bin/python3 scripts/test-shell.py`로 Tidy 활성화 후 앱 표시 버튼이 교체되는 경우도 확인합니다. 선택기는 교체된 버튼과 관계없이 Super+A 앱 목록에서 숨겨져야 합니다.

## Test coverage

- 화면 분할 경계, 창 사이 간격, 음수 좌표와 방향별 모니터 탐색
- 한국어·영어 설정 화면과 실제 가상 키보드 입력, 사용자 지정 단축키
- 배치 애니메이션의 실제 시작 위치·크기, 연속 배치와 모니터 간 이동
- 양 끝 모니터의 순환 이동, 모니터별 클리핑을 적용한 나가기·들어오기 모션과 연속 입력 정리
- 실제 가상 모니터를 위아래로 재배치한 상태에서 상하 단축키 이동·순환과 원래 모니터 구성 복원
- 좌우·상단 미리보기의 연속 표시·불투명도 유지, 선택기 옵션을 켜거나 꺼도 동일한 표시와 취소
- 최대화·복귀, 창·앱 보기의 드래그 배치와 화면 전환
- 모니터별 선택기 크기, 고해상도 배율, 타일 창의 공유 경계 조절
- Ubuntu Dock 설정을 따르는 선택기 슬라이드, 드래그 안내와 선택기 너비에 맞춘 감지 영역
- 실제 창 크기를 유지하는 축소 미리보기, 이동 추적·취소와 배치 애니메이션 연결
- 창·앱 보기의 드래그 즉시 축소, 포인터 고정·복귀와 작은 상태에서의 배치 전환
- 남은 공간의 창별 실시간 미리보기·제목, 같은 앱의 여러 창 선택·배치, 창 추가·종료·크기 변경 반영, 빈 곳 클릭·Esc 취소와 최소화된 창 복원
- 원본 소스 폴더를 삭제한 뒤 설치 도구 실행·설정 복구·제거
- 제거 전 확장 종료 확인, 기존 확장 복원 상태 검증과 삭제된 사용자 확장의 시스템 원본을 다음 로그인에 복원
- npm tarball 전역 설치, 읽기 전용 패키지, CLI 언어·의존성 검사와 설치된 복구 도구 연결
- 확장 재활성화·빠른 켜기/끄기, 예약 작업 취소와 데스크톱 설정 복원
- `winubun@winubun.local`에서 `tidy@hnode`로 이전, 이전 확장 종료·제거와 설정 유지, 업데이트 후 재로그인 안내
- 상단 한 행 선택기와 최대화 버튼 3열 × 2행 선택기의 개별 배치·클릭·드래그
- Super+A 앱 목록에서 선택기·드롭 영역·추가 검색 여백 해제와 창 보기 복귀
- 중첩된 Chromium 제목 표시줄, 한국어 ‘복구’ 버튼, 창 그림자를 포함한 접근성 좌표 변환

접근성 조회 회귀 검사는 `gjs -m tests/maximizeButton-smoke.js`로 실행합니다. 실제 Brave 검사는 `TIDY_BRAVE_BINARY`에 실행 파일을 지정하고 `python3 scripts/test-shell.py --brave-only`로 실행합니다. 별도 프로필·GTK 3 제목 표시줄·정적 `data:` 페이지를 사용하며, 테스트용 버튼 설정 모듈을 만들 C 컴파일러와 GTK 3 런타임이 필요합니다. Snap 내부 바이너리를 직접 사용하는 환경의 테스트에 한해 `TIDY_BRAVE_TEST_NO_SANDBOX=1`을 지정할 수 있으며, 실제 사용자 브라우저의 설정이나 실행 인자는 바꾸지 않습니다.

헤드리스 백엔드에서는 실제 마우스 제스처 대신 잡기 신호·포인터 좌표·Shell 드래그 콜백을 주입합니다. 실제 마우스 조작은 데스크톱에서 별도로 확인해야 합니다. GNOME 46–49와 X11은 실기 검증 전입니다.

## Diagnostics

기본 경로이며 XDG 디렉터리 설정을 따릅니다.

| 경로 | 용도 |
| --- | --- |
| `~/.local/share/gnome-shell/extensions/tidy@hnode/` | 확장과 설치된 관리 도구 |
| `~/.local/share/applications/winubun.desktop` | Tidy 실행기 |
| `~/.local/state/winubun/launcher.log` | 실행 오류 |
| `~/.local/state/winubun/preferences.log` | 설정 앱 로그 |
| `~/.local/state/winubun/handover.json` | 기존 타일링 확장 복원 기록 |

```bash
gnome-shell --version
gnome-extensions info tidy@hnode
journalctl --user -b --no-pager -g 'Tidy|winubun|JS ERROR'
```

GNOME은 세션 중 읽은 확장 JavaScript를 캐시합니다. 실행 코드 업데이트 시 `metadata.json`의 버전을 올리고 다시 로그인해 검증하세요. Python 설치 도구만 바뀐 경우에는 확장 코드 버전을 그대로 유지할 수 있습니다.

## References

- [GNOME extension anatomy](https://gjs.guide/extensions/overview/anatomy.html)
- [GNOME extension preferences](https://gjs.guide/extensions/development/preferences.html)
- [Mutter window API](https://gnome.pages.gitlab.gnome.org/mutter/meta/class.Window.html)
