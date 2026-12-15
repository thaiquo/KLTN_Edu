CREATE TABLE ai_chat_knowledge_documents (
    id UUID PRIMARY KEY,
    slug VARCHAR(120) NOT NULL UNIQUE,
    title VARCHAR(180) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    published_version INTEGER,
    created_by BIGINT NOT NULL,
    updated_by BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_ai_chat_knowledge_status CHECK (status IN ('DRAFT','PUBLISHED','HIDDEN'))
);

CREATE TABLE ai_chat_knowledge_versions (
    document_id UUID NOT NULL REFERENCES ai_chat_knowledge_documents(id),
    version INTEGER NOT NULL,
    title VARCHAR(180) NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    created_by BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (document_id, version)
);
