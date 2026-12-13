-- QMS 불량코드·검사특성 코드 마스터 수신용 MES 로컬 Projection 테이블을 생성한다(MASTER_DATA_STANDARD G10).
CREATE TABLE IF NOT EXISTS mes_defect_code_refs (
  qms_defect_id UUID PRIMARY KEY,
  defect_code VARCHAR(50) NOT NULL UNIQUE,
  defect_name VARCHAR(200) NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'PROCESS',
  severity VARCHAR(20) NOT NULL DEFAULT 'MAJOR',
  company_code VARCHAR(32) NOT NULL DEFAULT 'AX',
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  source_version INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mes_characteristic_code_refs (
  qms_characteristic_id UUID PRIMARY KEY,
  characteristic_code VARCHAR(64) NOT NULL UNIQUE,
  characteristic_name VARCHAR(200) NOT NULL,
  unit VARCHAR(20) NOT NULL DEFAULT 'EA',
  data_type VARCHAR(20) NOT NULL DEFAULT 'NUMERIC',
  company_code VARCHAR(32) NOT NULL DEFAULT 'AX',
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  source_version INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);
