# 토끼 사무실 (pixel-office-codex)

Claude 데스크톱 앱 채팅 뒤에 사무실 배경을 깔아 주는 테마예요.
Claude가 일하는 대로 토끼들이 사무실을 돌아다녀요. 검색할 땐 서류함, 명령어를 돌릴 땐 서버 앞, 일이 끝나면 소파로 가요.

<img src="docs/preview.png" width="100%" alt="어두운 대리석 사무실에서 토끼들이 일하고 쉬는 모습">

[spaut33/claude-pixel-office](https://github.com/spaut33/claude-pixel-office)를 바탕으로 만들었어요.
채팅 글씨가 잘 보이게 사무실을 어두운 대리석 톤으로 바꾸고, 캐릭터는 전부 토끼로 새로 그렸어요.

실제로 앱에 깔면 이렇게 보여요. 글씨 뒤는 흐리고 어둡게 덮여서 잘 읽히고, 양옆으로 사무실이 보여요.

<img src="docs/chat.png" width="100%" alt="데스크톱 앱 채팅 화면 뒤로 토끼 사무실이 보이는 모습">
## 창밖 풍경

창밖은 PC 시계를 따라 바뀌어요. 아침엔 해가 뜨고 낮엔 하늘이 파랗다가, 5시 반부터 노을이 지고 6시가 되면 밤이에요.
노을 시간을 고정해 둬서 퇴근 시간이 눈에 들어와요.

<img src="docs/times.png" width="100%" alt="아침 8시, 오후 2시, 노을 5시 45분, 밤 9시 사무실">

## 토끼들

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

## 토끼가 가는 곳

| Claude가 하는 일 | 토끼 위치 |
| --- | --- |
| 파일 수정 | 책상에서 타이핑 |
| 검색 (grep, find 등) | 서류함 |
| 파일 읽기 | 책장 |
| 그 밖의 셸 명령 | 서버 랙 |
| 웹 검색 | 지구본 |
| 메모리 읽기/저장 | 냉장고 |
| 일이 끝나면 | 소파에서 쉬기 |

벽에 걸린 보드는 컨텍스트가 얼마나 찼는지 보여 줘요. 많이 찰수록 책상에 종이가 쌓이고, 대화가 압축되면 청소부 토끼가 와서 치워요.

## 설치

데스크톱 앱에서 프롬프트 옆 **+** → Plugins → Add marketplace에 `alsnek01/pixel-office-codex`를 넣고 Add plugin을 누르면 돼요.

터미널에서는 이렇게 설치해요.

```bash
claude plugin install pixel-office-codex --marketplace alsnek01/pixel-office-codex
```

새 채팅부터 적용돼요. 원본 pixel-office를 같이 켜면 배경이 두 번 그려지니까 하나만 켜 주세요.

## 내 캐릭터로 바꾸기

`~/.claude/pixel-office/characters.png`에 캐릭터 시트를 넣어 두면 토끼 대신 그 그림으로 그려요.
시트 규격은 [NOTES.md](NOTES.md)에 있어요. 파일이 없으면 기본 토끼가 나와요.

## 참고

- 인터넷 연결은 쓰지 않아요. 읽는 파일은 위의 캐릭터 시트 하나뿐이에요.
- 다른 창에서 돌고 있는 Codex를 찾으려고, 세션을 시작할 때 PowerShell로 프로세스 목록을 한 번 확인해요.
- Claude Code 2.1.330에서 만들었어요.

라이선스는 원본을 따라 [MIT](LICENSE)예요.
