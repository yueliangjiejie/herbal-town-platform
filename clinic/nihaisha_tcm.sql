CREATE DATABASE IF NOT EXISTS nihaisha_tcm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE nihaisha_tcm;

CREATE TABLE users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL, real_name VARCHAR(64) NOT NULL,
  role VARCHAR(32) NOT NULL, phone VARCHAR(32) DEFAULT '', avatar VARCHAR(255) DEFAULT '',
  status INT NOT NULL DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE consultations (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, user_id BIGINT NOT NULL, chief_complaint VARCHAR(500) NOT NULL,
  status INT NOT NULL DEFAULT 0, current_stage VARCHAR(32) DEFAULT 'initial', safety_level VARCHAR(16) DEFAULT 'low',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, INDEX idx_consult_user(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE consultation_messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, consultation_id BIGINT NOT NULL, sender VARCHAR(16) NOT NULL,
  content TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, INDEX idx_message_consult(consultation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE differentiation_reports (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, consultation_id BIGINT NOT NULL UNIQUE, syndrome VARCHAR(255) NOT NULL,
  evidence TEXT NOT NULL, counterevidence TEXT, safety_notice TEXT NOT NULL, review_status INT DEFAULT 0,
  reviewer_id BIGINT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE tongue_reports (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, user_id BIGINT NOT NULL, consultation_id BIGINT NULL,
  image_path VARCHAR(255) NOT NULL, quality_json JSON, observations_json JSON,
  reviewer_id BIGINT NULL, review_status INT DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE herbs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(64) NOT NULL UNIQUE, nature VARCHAR(32) DEFAULT '', flavor VARCHAR(64) DEFAULT '',
  meridians_json JSON, functions_json JSON, toxicity INT DEFAULT 0, source VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE formulas (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(128) NOT NULL UNIQUE, description TEXT,
  indications_json JSON, syndromes_json JSON, source VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE formula_herbs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, formula_id BIGINT NOT NULL, herb_id BIGINT NOT NULL,
  dose VARCHAR(64) DEFAULT '', role VARCHAR(32) DEFAULT '待补录', source VARCHAR(255) NOT NULL,
  UNIQUE KEY uk_formula_herb(formula_id, herb_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE pulse_assessments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, user_id BIGINT NOT NULL, consultation_id BIGINT NULL,
  rate INT NOT NULL, position VARCHAR(32), rhythm VARCHAR(32), strength VARCHAR(32),
  answers_json JSON, candidates_json JSON, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE constitution_assessments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, user_id BIGINT NOT NULL, questionnaire_version VARCHAR(32),
  answers_json JSON, scores_json JSON, primary_type VARCHAR(32), secondary_types_json JSON,
  interpretation TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE knowledge_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, item_type VARCHAR(32) NOT NULL, title VARCHAR(255) NOT NULL,
  summary TEXT, content LONGTEXT NOT NULL, source VARCHAR(255) NOT NULL, status INT DEFAULT 2,
  version INT DEFAULT 1, created_by BIGINT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_knowledge_type(item_type), INDEX idx_knowledge_title(title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE graph_relations (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, source_item_id BIGINT NOT NULL, target_item_id BIGINT NOT NULL,
  relation_type VARCHAR(64) NOT NULL, evidence_source VARCHAR(255), status INT DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE compatibility_rules (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, rule_code VARCHAR(64) NOT NULL UNIQUE, rule_type VARCHAR(32) NOT NULL,
  subject_a VARCHAR(64) NOT NULL, subject_b VARCHAR(64) DEFAULT '', severity VARCHAR(16) NOT NULL,
  message TEXT NOT NULL, source VARCHAR(255) NOT NULL, status INT DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE review_tasks (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, resource_type VARCHAR(32) NOT NULL, resource_id BIGINT NOT NULL,
  submitter_id BIGINT NOT NULL, reviewer_id BIGINT NULL, status INT DEFAULT 0, comment TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE town_entry_tickets (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, token_hash VARCHAR(128) NOT NULL UNIQUE,
  user_id BIGINT NOT NULL, scene_id VARCHAR(64) DEFAULT 'clinic', source VARCHAR(64) DEFAULT 'herbal-town',
  expires_at DATETIME NOT NULL, used_at DATETIME NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_town_ticket_user(user_id), INDEX idx_town_ticket_expires(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE town_entry_ticket_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, ticket_id BIGINT NULL, user_id BIGINT NULL,
  token_hash VARCHAR(128) NOT NULL, event_type VARCHAR(32) NOT NULL, scene_id VARCHAR(64) DEFAULT 'clinic',
  detail VARCHAR(255) DEFAULT '', created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ticket_event_ticket(ticket_id), INDEX idx_ticket_event_user(user_id),
  INDEX idx_ticket_event_hash(token_hash), INDEX idx_ticket_event_type(event_type), INDEX idx_ticket_event_created(created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE town_city_assets (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, city_id VARCHAR(64) NOT NULL UNIQUE,
  hometown VARCHAR(64) NOT NULL, province VARCHAR(64) DEFAULT '', name_en VARCHAR(64) DEFAULT '',
  description TEXT, source_map_image VARCHAR(255) DEFAULT '', map_image VARCHAR(255) DEFAULT '',
  width INT DEFAULT 0, height INT DEFAULT 0, tile_dim INT DEFAULT 0, tiles_w INT DEFAULT 0, tiles_h INT DEFAULT 0,
  walkable_json LONGTEXT, features_json TEXT, npc_spawns_json TEXT, source_refs_json TEXT,
  asset_checksum VARCHAR(128) DEFAULT '', asset_status INT DEFAULT 0,
  rights_status VARCHAR(32) DEFAULT 'unknown', watermark_status VARCHAR(32) DEFAULT 'unknown', fact_check_status VARCHAR(32) DEFAULT 'pending',
  reviewer_id BIGINT NULL, review_comment TEXT, submitted_at DATETIME NULL, reviewed_at DATETIME NULL, published_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_city_asset_status(asset_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 以下四个账号原始密码均为 123456，已使用 bcrypt 哈希。
INSERT INTO users(username,password_hash,real_name,role,avatar,status) VALUES
('admin','$2b$12$glCPDeDEwaYxV.G9xorSsObBmLo9IHnmEGQHRpjFb2K1ebXQUcNQa','系统管理员','admin','/uploads/avatar-admin.png',1),
('doctor','$2b$12$glCPDeDEwaYxV.G9xorSsObBmLo9IHnmEGQHRpjFb2K1ebXQUcNQa','李老中医','doctor','/uploads/avatar-doctor.png',1),
('operator','$2b$12$glCPDeDEwaYxV.G9xorSsObBmLo9IHnmEGQHRpjFb2K1ebXQUcNQa','知识运营员','operator','/uploads/avatar-operator.png',1),
('user','$2b$12$glCPDeDEwaYxV.G9xorSsObBmLo9IHnmEGQHRpjFb2K1ebXQUcNQa','体验用户','user','/uploads/avatar-user.png',1),
('user02','$2b$12$glCPDeDEwaYxV.G9xorSsObBmLo9IHnmEGQHRpjFb2K1ebXQUcNQa','王青山','user','',1);

INSERT INTO consultations(user_id,chief_complaint,status,current_stage,safety_level) VALUES
(4,'怕冷无汗，头项不舒服',1,'review','low'),(4,'近期睡眠浅，口干',0,'questioning','low'),
(5,'饭后腹胀，食欲不佳',1,'review','low'),(5,'口苦、大便黏滞',0,'questioning','medium'),
(4,'心悸且乏力',0,'initial','medium');

INSERT INTO consultation_messages(consultation_id,sender,content) VALUES
(1,'user','怕冷无汗，头项不舒服'),(1,'assistant','是否发热？口渴吗？'),
(1,'user','微热，口不渴'),(2,'user','近期睡眠浅，口干'),(2,'assistant','是否有手足心热或盗汗？');

INSERT INTO differentiation_reports(consultation_id,syndrome,evidence,counterevidence,safety_notice,review_status) VALUES
(1,'表寒倾向（待复核）','恶寒、无汗、头项不舒服','需核对脉象与舌象','仅用于学习与辨证辅助',0),
(3,'脾气虚倾向（待复核）','饭后腹胀、食欲不佳','需核对二便与舌脉','仅用于学习与辨证辅助',0),
(4,'湿热倾向（待复核）','口苦、大便黏滞','信息不足','仅用于学习与辨证辅助',0),
(2,'阴虚倾向（待复核）','口干、睡眠浅','需核对寒热','仅用于学习与辨证辅助',0),
(5,'信息不足','心悸乏力','需排除器质性问题','如伴胸痛、呼吸困难请立即就医',0);

INSERT INTO tongue_reports(user_id,consultation_id,image_path,quality_json,tongue_body_json,coating_json,review_status) VALUES
(4,1,'/uploads/tongue-sample-1.png',JSON_OBJECT('status','review'),JSON_OBJECT('color','待标注'),JSON_OBJECT(),0),
(4,2,'/uploads/tongue-sample-2.png',JSON_OBJECT('status','review'),JSON_OBJECT('color','待标注'),JSON_OBJECT(),0),
(5,3,'/uploads/tongue-sample-3.png',JSON_OBJECT('status','review'),JSON_OBJECT('color','待标注'),JSON_OBJECT(),0),
(5,4,'/uploads/tongue-sample-4.png',JSON_OBJECT('status','review'),JSON_OBJECT('color','待标注'),JSON_OBJECT(),0),
(4,5,'/uploads/tongue-sample-5.png',JSON_OBJECT('status','review'),JSON_OBJECT('color','待标注'),JSON_OBJECT(),0);

INSERT INTO pulse_assessments(user_id,consultation_id,rate,position,rhythm,strength,candidates_json) VALUES
(4,1,72,'浮','匀齐','有力',JSON_ARRAY('浮脉')),(4,2,86,'中','匀齐','无力',JSON_ARRAY('细脉待辨')),
(5,3,68,'沉','匀齐','无力',JSON_ARRAY('沉脉','弱脉')),(5,4,94,'中','匀齐','有力',JSON_ARRAY('数脉')),
(4,5,78,'中','不齐','中',JSON_ARRAY('结代待辨'));

INSERT INTO constitution_assessments(user_id,questionnaire_version,answers_json,scores_json,primary_type,secondary_types_json,interpretation) VALUES
(4,'2026.1',JSON_OBJECT(),JSON_OBJECT('气虚质',80),'气虚质',JSON_ARRAY(),'仅为体质倾向'),
(4,'2026.1',JSON_OBJECT(),JSON_OBJECT('阳虚质',70),'阳虚质',JSON_ARRAY('气虚质'),'仅为体质倾向'),
(5,'2026.1',JSON_OBJECT(),JSON_OBJECT('痰湿质',75),'痰湿质',JSON_ARRAY(),'仅为体质倾向'),
(5,'2026.1',JSON_OBJECT(),JSON_OBJECT('湿热质',85),'湿热质',JSON_ARRAY('痰湿质'),'仅为体质倾向'),
(4,'2026.1',JSON_OBJECT(),JSON_OBJECT('平和质',65),'平和质',JSON_ARRAY(),'仅为体质倾向');

INSERT INTO knowledge_items(item_type,title,summary,content,source,status,version,created_by) VALUES
('经方','桂枝汤','太阳中风方证学习入口','恶风、汗出、脉浮缓等线索需交叉核对。','《伤寒论》相关条文',2,1,3),
('经方','麻黄汤','太阳伤寒方证学习入口','恶寒、无汗、身痛等线索需交叉核对。','《伤寒论》相关条文',2,1,3),
('条文','太阳之为病','六经辨证基础条文','脉浮，头项强痛而恶寒。','《伤寒论》',2,1,3),
('药材','桂枝','辛甘温','发汗解肌、温通经脉等传统记载。','《神农本草经》与课程整理',2,1,3),
('药材','甘草','甘平，配伍中常见','需注意与甘遂等传统禁忌。','中药配伍禁忌资料',2,1,3),
('穴位','足三里','足阳明胃经合穴','定位与主治仅供课程学习。','针灸课程整理',2,1,3),
('配穴','足三里配中脨','脾胃相关学习组合','不提供进针深度或操作指令。','针灸课程整理',2,1,3),
('28脉','浮脉','轻取即得，重按稍减','需结合寸关尺与兼脉辨别。','脉学知识库',2,1,3),
('28脉','沉脉','轻取不应，重按始得','自测容易受按压力度影响。','脉学知识库',2,1,3),
('黄帝内经','阴阳应象大论','阴阳理论学习入口','理解阴阳对待、消长与转化的理论框架。','《黄帝内经·素问》',2,1,3);

INSERT INTO graph_relations(source_item_id,target_item_id,relation_type,evidence_source,status) VALUES
(1,3,'条文依据','《伤寒论》',1),(1,4,'组成','方剂知识库',1),(2,3,'六经关联','《伤寒论》',1),
(6,7,'配穴关联','针灸课程',1),(5,1,'组成','方剂知识库',1);

INSERT INTO compatibility_rules(rule_code,rule_type,subject_a,subject_b,severity,message,source,status) VALUES
('18F-GC-GS','十八反','甘草','甘遂','critical','不应自行合用','中药配伍禁忌知识库',1),
('18F-WT-BX','十八反','乌头','半夏','critical','须专业医师严格审核','中药配伍禁忌知识库',1),
('18F-LX-RS','十八反','藜芦','人参','high','建议停止自行配伍','中药配伍禁忌知识库',1),
('PREG-ALL','孕产','*','', 'high','孕期用药必须当面评估','系统安全边界',1),
('ALLERGY-PROFILE','过敏','*','', 'critical','档案过敏项必须拦截','用户健康档案',1);

INSERT INTO review_tasks(resource_type,resource_id,submitter_id,reviewer_id,status,comment) VALUES
('report',1,4,2,0,''),('report',2,5,2,0,''),('knowledge',1,3,2,1,'已核对来源'),
('knowledge',2,3,2,0,''),('rule',1,3,2,0,'需复核来源版本');
