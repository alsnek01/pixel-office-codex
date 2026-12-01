# Pixel Office Codex — 토끼 사무실

Claude 데스크톱 앱(Code 탭) 채팅 뒤에 깔리는 사무실 배경 테마입니다. Claude와 서브에이전트, Codex가 토끼 직원이 되어, Claude가 지금 하는 일을 사무실 안에서 그대로 연기합니다.

<img src="docs/preview.png" width="100%" alt="어두운 대리석 사무실을 위에서 본 그림. 책상 8개, 책장, 서류함, 서버 랙, 지구본, 냉장고가 있는 탕비실과 소파. 토끼 직원들이 책상에서 일하거나 스테이션 앞에 서 있고, 몇 마리는 쉬고 있다.">

[spaut33/claude-pixel-office](https://github.com/spaut33/claude-pixel-office) 0.3.3(MIT)을 포크해서 그림과 동작을 바꾼 버전입니다.

## 원본과 다른 점

- **어두운 대리석 사무실**: 채팅 글씨가 잘 보이도록 전체를 어두운 톤으로 맞췄습니다.
- **토끼 직원**: 모델마다 다른 오리지널 토끼 캐릭터를 쓰고, 털빛은 3종씩 있습니다.

  | 누구 | 모습 |
  | --- | --- |
  | Claude | 크림색, 주황 앞치마 |
  | Codex | 흰회색, 한쪽 귀가 접힘, 초록 후드 |
  | Opus | 초코색, 안경 |
  | Fable | 분홍베이지, 귀에 꽃 |
  | Sonnet | 회색, 헤드폰 |
  | Haiku | 꼬마 흰토끼, 분홍 앞치마 |
  | 그 밖의 모델 | 연갈색, 파란 멜빵 |
  | 청소부 | 황갈색, 모자와 대걸레 |

- **창밖이 PC 시계를 따라감**: 새벽, 아침, 한낮, 오후가 지나가고, 17:30부터 노을이 지다가 18:00에 밤이 됩니다. 노을 시간은 고정이라 퇴근 시간이 한눈에 보입니다. 배경을 다시 그리지 않고 CSS 애니메이션만으로 바뀝니다.
- **당근 간식**: 쉬는 토끼가 가끔 당근을 꺼내 네 입에 나눠 먹습니다.
- **Codex 토끼**:
  - 이 세션에서 Codex를 실행하면 초록 후드 토끼가 출근합니다. MCP `codex` 도구와 셸의 `codex exec` 둘 다 해당됩니다.
  - 실행이 끝나거나 멈추면 퇴근합니다.
  - 테마가 켜지기 전에 시작했거나 다른 세션에서 돌고 있는 Codex는 세션이 시작될 때 한 번 찾아서 들어옵니다.
- **순간이동 없음**: 걷는 도중에 목적지가 바뀌어도 지금 서 있는 자리에서 다시 출발합니다. 앉고 일어서는 자세만 즉시 바뀝니다.

## 사무실에서 일어나는 일

| Claude가… | 토끼는… |
| --- | --- |
| 파일을 고치거나 쓸 때 | 책상에서 타이핑 |
| 생각하거나 서브에이전트에게 일을 맡길 때 | 책상에 앉아 있음 |
| 사용자 답을 기다릴 때 | 책상에서 물음표 |
| 검색할 때 (Grep, Glob, `rg`, `grep`, `find`, `ls`) | 서류함 |
| 파일을 읽을 때 (Read, `cat`, `head`, `jq`) | 책장 |
| 그 밖의 셸 명령을 실행할 때 | 서버 랙 |
| 웹을 쓸 때 (WebFetch, WebSearch, 브라우저) | 지구본 |
| 메모리를 읽거나 저장할 때 | 냉장고 (저장하면 문에 메모가 붙음) |
| 턴을 끝냈을 때 | 몇 초 뒤 쉬러 감 |

- 서브에이전트는 문으로 들어와 빈 책상에서 일하고, 끝나면 2분 쉬다가 퇴근합니다.
- 벽의 보드는 컨텍스트가 얼마나 찼는지 보여 줍니다. 차오를수록 책상과 바닥에 종이가 쌓이고, 컨텍스트가 압축되면 청소부가 와서 치웁니다.
- 도구 하나가 끝나도 2.5초는 그 자리에 머물고, 도구 사이에 생각하는 동안에는 책상으로 돌아옵니다.

## 설치

Claude 데스크톱 앱에서 프롬프트 옆 **+** → **Plugins** → **Add marketplace**에 `alsnek01/pixel-office-codex`를 넣고 **Add plugin**을 누릅니다.

터미널에서는 다음과 같이 설치합니다.

```bash
claude plugin install pixel-office-codex --marketplace alsnek01/pixel-office-codex
```

- 다음 세션부터 Code 탭 채팅 뒤에 사무실이 나타납니다.
- 원본 `pixel-office`와 같이 켜면 배경이 두 번 그려지니 하나만 켜 두세요.
- Claude Code 2.1.330에서 만들고 시험했습니다.

## 내 캐릭터 그려 넣기

`~/.claude/pixel-office/characters.png`에 캐릭터 시트를 두면, 세션이 시작될 때 한 번 읽어서 기본 토끼 대신 씁니다. Windows에서는 `%USERPROFILE%\.claude\pixel-office\characters.png`입니다. 파일이 없으면 기본 토끼를 씁니다.

- 크기: 720×1152 px, 투명 PNG, 2 MiB 이하
- 열 10개: claude, plain, opus, fable, sonnet, haiku, codex, janitor, extra1, extra2
- 행 12개: 정면 대기, 정면 걷기 A·B, 뒷면 대기, 뒷면 걷기 A·B, 오른쪽 대기, 오른쪽 걷기, 책상 타이핑(뒤), 휴식 착석(앞), 오른쪽 착석, 책 들기(앞)
- 한 칸은 72×96 px이고, 중심은 x=36, 발 기준선은 y=92입니다. 왼쪽 방향은 오른쪽 그림을 뒤집어 씁니다.
- 바꾸지 않은 열과 완전히 비운 열은 기본 토끼를 씁니다. extra1·extra2를 채우면 서브에이전트 모습에 추가됩니다.

## 개인정보

- 네트워크 요청을 하지 않습니다.
- 읽는 파일은 위의 캐릭터 시트 하나뿐이고, 쓰는 파일은 없습니다.
- 보는 것은 Claude가 부른 도구 이름, 도구가 다루는 파일 경로, 셸 명령줄, 서브에이전트 작업 설명, 컨텍스트 사용량입니다. 셸 명령줄은 검색·읽기·메모리 저장을 가려낼 때만 씁니다.
- Codex 프로세스 확인 때문에 세션 시작 시 PowerShell로 `codex.exe exec` 프로세스 목록을 한 번 조회합니다. 그렇게 찾은 Codex 토끼가 있는 동안에만 60초마다 다시 확인합니다.

## 개발

```bash
git clone https://github.com/alsnek01/pixel-office-codex
claude --plugin-dir ./pixel-office-codex
claude plugin validate ./pixel-office-codex
claude plugin test ./pixel-office-codex
```

구조와 동작 규칙은 [NOTES.md](NOTES.md)에 정리돼 있습니다.

## 라이선스

[MIT](LICENSE). 원본 저작권은 spaut33에게 있습니다.
