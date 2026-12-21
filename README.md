# ¡Vamos! 스페인어: 배포 가이드

광고 없는 왕초보 스페인어 앱이에요. 사람마다 이메일로 로그인해서 **각자 진도가 따로 저장**되고, 폰, 아이패드, 컴퓨터에 **앱처럼 설치**할 수 있어요.

## 폴더 안에 있는 파일

| 파일 | 하는 일 |
|---|---|
| `index.html` | 앱 본체 |
| `config.js` | Supabase 주소랑 키를 넣는 곳 (**여기만 고치면 돼요**) |
| `manifest.webmanifest`, `sw.js`, `icons/` | 홈 화면 설치, 오프라인용 |
| `supabase-setup.sql` | Supabase에 진도 저장 테이블을 만드는 코드 |

---

## 1단계: Supabase 만들기 (약 5분)

1. https://supabase.com 에 들어가서 **Start your project**를 누르고 GitHub 계정으로 가입해요.
2. **New project**를 눌러요.
   - Name: `vamos` (아무거나 괜찮아요)
   - Database Password: 아무거나 정하고 따로 적어 두세요.
   - Region: `Northeast Asia (Seoul)`이나 가까운 곳
   - **Create new project**를 누르고 1~2분 기다려요.
3. 왼쪽 메뉴 **SQL Editor** → **New query**를 눌러요. `supabase-setup.sql` 내용을 전부 복사해서 붙여 넣고 **Run**을 누르세요. "Success"가 나오면 돼요.
4. 왼쪽 아래 **Project Settings**(톱니바퀴) → **API**(또는 **Data API**)로 가요.
   - **Project URL**을 복사해요 (예: `https://abcdefgh.supabase.co`).
   - **anon public** 키를 복사해요 (`eyJ...`로 시작하는 긴 글자).
5. `config.js`를 메모장으로 열어서 두 값을 붙여 넣고 저장해요.
   ```js
   window.VAMOS_CONFIG = {
     supabaseUrl: "https://abcdefgh.supabase.co",
     supabaseAnonKey: "eyJhbGciOi..."
   };
   ```
   > anon 키는 공개돼도 괜찮은 키예요. 3번의 SQL이 "각자 자기 진도만 볼 수 있게" 막아 줘요. **service_role 키는 절대 넣지 마세요.**

### 로그인 메일에 6자리 코드 넣기 (중요!)

아이폰이나 아이패드에서 홈 화면 앱으로 쓸 때는, 메일의 링크를 누르면 앱이 아니라 사파리가 열려요. 그래서 **코드를 입력해서 로그인**하는 게 편해요.

1. 왼쪽 메뉴 **Authentication** → **Emails**(또는 **Email Templates**)로 가요.
2. **Magic Link** 템플릿에 아래 한 줄을 추가하고 저장해요.
   ```html
   <h2>로그인 코드: {{ .Token }}</h2>
   ```
3. **Confirm signup** 템플릿에도 똑같이 추가해요. 처음 가입하는 사람한테는 이 메일이 가요.

---

## 2단계: GitHub Pages로 배포하기 (약 5분)

1. https://github.com 에 로그인하고 오른쪽 위 **+** → **New repository**를 눌러요.
   - Repository name: `vamos` (이게 주소에 들어가요)
   - **Public**을 선택해요 (무료 GitHub Pages는 공개 저장소에서만 돼요).
   - **Create repository**를 눌러요.
2. 새 저장소 화면에서 **uploading an existing file**을 누르고, 이 폴더 안의 **파일과 `icons` 폴더를 전부** 끌어다 놓아요. 그다음 **Commit changes**를 눌러요.
   > 폴더 자체가 아니라 **폴더 안의 내용물**을 올려야 해요. 저장소 첫 화면에 `index.html`이 바로 보이면 맞아요.
3. 저장소의 **Settings** → 왼쪽 **Pages**로 가요.
   - Source: **Deploy from a branch**
   - Branch: **main**, 폴더 **/(root)** → **Save**
4. 1~2분 뒤에 새로고침하면 위쪽에 주소가 나와요.
   `https://내아이디.github.io/vamos/`

## 3단계: Supabase에 앱 주소 알려 주기

1. Supabase → **Authentication** → **URL Configuration**으로 가요.
2. **Site URL**에 `https://내아이디.github.io/vamos/`를 넣어요.
3. **Redirect URLs**에도 같은 주소를 추가하고 저장해요.

이제 끝! 🎉 주소를 열고 이메일로 로그인해 보세요.

---

## 폰이나 아이패드에 설치하기

- **아이폰, 아이패드**: 사파리로 주소를 열고 공유 버튼 → **홈 화면에 추가**를 누르세요.
- **안드로이드**: 크롬으로 열고 ⋮ 메뉴 → **앱 설치**(또는 홈 화면에 추가)를 누르세요.
- **컴퓨터 (크롬, 엣지)**: 주소창 오른쪽의 설치 아이콘을 누르거나, 앱 홈에 나오는 **앱 설치** 버튼을 누르세요.

## 앱을 고친 다음 업데이트하기

1. GitHub 저장소에서 바뀐 파일을 다시 올려요 (**Add file → Upload files**, 같은 이름이면 덮어써져요).
2. `sw.js` 맨 위의 `VERSION = 'vamos-v1'`을 `'vamos-v2'`처럼 숫자를 올려 주면, 설치된 앱도 새 버전으로 바뀌어요.

## 알아 두면 좋은 것

- **이메일 발송 한도**: Supabase 무료 기본 메일은 한 시간에 몇 통만 보낼 수 있어요. 사람이 많아지면 **Authentication → Emails → SMTP Settings**에서 Resend 같은 메일 서비스를 연결하세요.
- **로그인 없이 써 보기**를 누르면 그 기기에만 진도가 저장돼요. 나중에 로그인하면 그 진도가 계정으로 옮겨져요 (계정이 비어 있을 때만).
- **말하기 연습**: 브라우저가 지원하면 마이크로, 안 되면 키보드 입력(키보드의 마이크 버튼)으로 바뀌어요.
- **AI 질문 채팅**은 이번 버전에는 빠져 있어요. 나중에 Supabase Edge Function이랑 Claude API 키로 넣을 수 있어요.
- 사용자 목록은 Supabase → **Authentication → Users**에서, 진도 데이터는 **Table Editor → progress**에서 볼 수 있어요.
