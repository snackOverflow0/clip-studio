# 04 — Database

Supabase Postgres. The schema is in [`database/migrations/`](../database/migrations), run in order. The end-to-end check is in [`checks/`](../checks/README.md).

## Entity relationships

```mermaid
erDiagram
    ar_effects ||--o{ clips : "effect_id"
    clips ||--o{ appeals : "clip_id"
    clips ||--o{ clip_hashtags : "clip_id"
    clips ||--o{ comments : "clip_id"
    clips ||--o{ likes : "clip_id"
    clips ||--o{ moderation_actions : "clip_id"
    clips ||--o{ notifications : "clip_id"
    clips ||--o{ reports : "clip_id"
    clips ||--o{ saves : "clip_id"
    clips ||--o{ shares : "clip_id"
    clips ||--o{ views : "clip_id"
    comments ||--o{ comments : "parent_id"
    hashtags ||--o{ clip_hashtags : "hashtag_id"
    moderation_actions ||--o{ appeals : "action_id"
    profiles ||--o{ appeals : "creator_id"
    profiles ||--o{ appeals : "decided_by"
    profiles ||--o{ clips : "creator_id"
    profiles ||--o{ comments : "user_id"
    profiles ||--o{ follows : "follower_id"
    profiles ||--o{ follows : "following_id"
    profiles ||--o{ likes : "user_id"
    profiles ||--o{ moderation_actions : "moderator_id"
    profiles ||--o{ notifications : "actor_id"
    profiles ||--o{ notifications : "user_id"
    profiles ||--o{ push_subscriptions : "user_id"
    profiles ||--o{ reports : "reporter_id"
    profiles ||--o{ saves : "user_id"
    profiles ||--o{ shares : "user_id"
    profiles ||--o{ views : "viewer_id"
    reports ||--o{ moderation_actions : "report_id"
    profiles {
        uuid id PK
        citext username
        text display_name
        text bio
        text avatar_url
        text role
        boolean is_suspended
        timestamptz created_at
        timestamptz updated_at
    }
    ar_effects {
        uuid id PK
        text slug
        text name
        text description
        text kind
        boolean web_supported
        boolean mobile_supported
        text fallback_kind
        text asset_url
        jsonb config
        boolean is_active
        int sort_order
        timestamptz created_at
        timestamptz updated_at
    }
    clips {
        uuid id PK
        uuid creator_id FK
        text video_path
        text thumbnail_path
        text caption
        numeric duration_seconds
        numeric trim_start
        uuid effect_id FK
        text location_name
        double location_lat
        double location_lng
        boolean allow_comments
        text status
        int view_count
        int like_count
        int comment_count
        int share_count
        int save_count
        timestamptz created_at
        timestamptz updated_at
    }
    hashtags {
        uuid id PK
        citext tag
        timestamptz created_at
    }
    clip_hashtags {
        uuid clip_id FK
        uuid hashtag_id FK
    }
    likes {
        uuid user_id FK
        uuid clip_id FK
        timestamptz created_at
    }
    saves {
        uuid user_id FK
        uuid clip_id FK
        timestamptz created_at
    }
    follows {
        uuid follower_id FK
        uuid following_id FK
        timestamptz created_at
    }
    comments {
        uuid id PK
        uuid clip_id FK
        uuid user_id FK
        uuid parent_id FK
        text body
        timestamptz created_at
    }
    shares {
        uuid id PK
        uuid clip_id FK
        uuid user_id FK
        text channel
        timestamptz created_at
    }
    views {
        uuid id PK
        uuid clip_id FK
        uuid viewer_id FK
        numeric watched_seconds
        boolean completed
        text platform
        timestamptz created_at
    }
    reports {
        uuid id PK
        uuid clip_id FK
        uuid reporter_id FK
        text reason
        text details
        text status
        timestamptz created_at
        timestamptz resolved_at
    }
    moderation_actions {
        uuid id PK
        uuid clip_id FK
        uuid report_id FK
        uuid appeal_id
        uuid moderator_id FK
        text action
        text note
        timestamptz created_at
    }
    appeals {
        uuid id PK
        uuid clip_id FK
        uuid creator_id FK
        uuid action_id FK
        text message
        text status
        uuid decided_by FK
        text decision_note
        timestamptz decided_at
        timestamptz created_at
    }
    notifications {
        uuid id PK
        uuid user_id FK
        uuid actor_id FK
        text type
        uuid clip_id FK
        text body
        timestamptz read_at
        timestamptz created_at
    }
    push_subscriptions {
        uuid id PK
        uuid user_id FK
        text platform
        text endpoint
        jsonb keys
        timestamptz created_at
    }
```

## Tables

### `profiles`  ·  0001_profiles_and_roles.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK → auth |
| username | citext |  |
| display_name | text |  |
| bio | text |  |
| avatar_url | text |  |
| role | text |  |
| is_suspended | boolean |  |
| created_at | timestamptz |  |
| updated_at | timestamptz |  |

### `ar_effects`  ·  0002_clips_hashtags_effects.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| slug | text |  |
| name | text |  |
| description | text |  |
| kind | text |  |
| web_supported | boolean |  |
| mobile_supported | boolean |  |
| fallback_kind | text |  |
| asset_url | text |  |
| config | jsonb |  |
| is_active | boolean |  |
| sort_order | int |  |
| created_at | timestamptz |  |
| updated_at | timestamptz |  |

### `clips`  ·  0002_clips_hashtags_effects.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| creator_id | uuid | FK → profiles |
| video_path | text |  |
| thumbnail_path | text |  |
| caption | text |  |
| duration_seconds | numeric |  |
| trim_start | numeric |  |
| effect_id | uuid | FK → ar_effects |
| location_name | text |  |
| location_lat | double |  |
| location_lng | double |  |
| allow_comments | boolean |  |
| status | text |  |
| view_count | int |  |
| like_count | int |  |
| comment_count | int |  |
| share_count | int |  |
| save_count | int |  |
| created_at | timestamptz |  |
| updated_at | timestamptz |  |

### `hashtags`  ·  0002_clips_hashtags_effects.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| tag | citext |  |
| created_at | timestamptz |  |

### `clip_hashtags`  ·  0002_clips_hashtags_effects.sql

| Column | Type | Key |
|---|---|---|
| clip_id | uuid | FK → clips |
| hashtag_id | uuid | FK → hashtags |

### `likes`  ·  0003_engagement.sql

| Column | Type | Key |
|---|---|---|
| user_id | uuid | FK → profiles |
| clip_id | uuid | FK → clips |
| created_at | timestamptz |  |

### `saves`  ·  0003_engagement.sql

| Column | Type | Key |
|---|---|---|
| user_id | uuid | FK → profiles |
| clip_id | uuid | FK → clips |
| created_at | timestamptz |  |

### `follows`  ·  0003_engagement.sql

| Column | Type | Key |
|---|---|---|
| follower_id | uuid | FK → profiles |
| following_id | uuid | FK → profiles |
| created_at | timestamptz |  |

### `comments`  ·  0003_engagement.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| clip_id | uuid | FK → clips |
| user_id | uuid | FK → profiles |
| parent_id | uuid | FK → comments |
| body | text |  |
| created_at | timestamptz |  |

### `shares`  ·  0003_engagement.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| clip_id | uuid | FK → clips |
| user_id | uuid | FK → profiles |
| channel | text |  |
| created_at | timestamptz |  |

### `views`  ·  0003_engagement.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| clip_id | uuid | FK → clips |
| viewer_id | uuid | FK → profiles |
| watched_seconds | numeric |  |
| completed | boolean |  |
| platform | text |  |
| created_at | timestamptz |  |

### `reports`  ·  0004_moderation.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| clip_id | uuid | FK → clips |
| reporter_id | uuid | FK → profiles |
| reason | text |  |
| details | text |  |
| status | text |  |
| created_at | timestamptz |  |
| resolved_at | timestamptz |  |

### `moderation_actions`  ·  0004_moderation.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| clip_id | uuid | FK → clips |
| report_id | uuid | FK → reports |
| appeal_id | uuid |  |
| moderator_id | uuid | FK → profiles |
| action | text |  |
| note | text |  |
| created_at | timestamptz |  |

### `appeals`  ·  0004_moderation.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| clip_id | uuid | FK → clips |
| creator_id | uuid | FK → profiles |
| action_id | uuid | FK → moderation_actions |
| message | text |  |
| status | text |  |
| decided_by | uuid | FK → profiles |
| decision_note | text |  |
| decided_at | timestamptz |  |
| created_at | timestamptz |  |

### `notifications`  ·  0005_notifications.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK → profiles |
| actor_id | uuid | FK → profiles |
| type | text |  |
| clip_id | uuid | FK → clips |
| body | text |  |
| read_at | timestamptz |  |
| created_at | timestamptz |  |

### `push_subscriptions`  ·  0005_notifications.sql

| Column | Type | Key |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK → profiles |
| platform | text |  |
| endpoint | text |  |
| keys | jsonb |  |
| created_at | timestamptz |  |

## Set up

1. Open the Supabase project → **SQL Editor**.
2. Run the files in `database/migrations/` in order.
3. Make yourself an admin: `update public.profiles set role = 'admin' where username = 'your-username';`
