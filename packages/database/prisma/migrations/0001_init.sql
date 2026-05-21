-- CreateTable
CREATE TABLE "clubs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "short_name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "logo_url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active'
);

-- CreateTable
CREATE TABLE "club_memberships" (
    "club_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',

    PRIMARY KEY ("club_id", "student_id"),
    CONSTRAINT "club_memberships_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "club_memberships_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "escalation_requests" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "club_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reason" TEXT NOT NULL,
    "resolved_by_id" INTEGER,
    "resolved_at" DATETIME,
    CONSTRAINT "escalation_requests_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "escalation_requests_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "escalation_requests_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "students" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "courses" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "faculty" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "course_modes" (
    "mode" TEXT NOT NULL PRIMARY KEY
);

-- CreateTable
CREATE TABLE "course_locations" (
    "location" TEXT NOT NULL PRIMARY KEY
);

-- CreateTable
CREATE TABLE "course_offerings" (
    "code" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "location" TEXT NOT NULL,

    PRIMARY KEY ("code", "mode", "location"),
    CONSTRAINT "course_offerings_code_fkey" FOREIGN KEY ("code") REFERENCES "courses" ("code") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "course_offerings_mode_fkey" FOREIGN KEY ("mode") REFERENCES "course_modes" ("mode") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "course_offerings_location_fkey" FOREIGN KEY ("location") REFERENCES "course_locations" ("location") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "elections" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "started_at" DATETIME,
    "ended_at" DATETIME,
    "club_id" INTEGER NOT NULL,
    CONSTRAINT "elections_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_cryptographies" (
    "electionId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "algorithm" TEXT NOT NULL,
    "modulus_length" INTEGER NOT NULL,
    "public_exponent" BLOB NOT NULL,
    "hash" TEXT NOT NULL,
    "private_key" BLOB NOT NULL,
    "public_key" BLOB NOT NULL,
    CONSTRAINT "election_cryptographies_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_attendances" (
    "electionId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" DATETIME,
    "voter_hash" TEXT,

    PRIMARY KEY ("electionId", "userId"),
    CONSTRAINT "election_attendances_electionId_fkey" FOREIGN KEY ("electionId") REFERENCES "elections" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "election_attendances_userId_fkey" FOREIGN KEY ("userId") REFERENCES "students" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_positions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "election_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "winners_count" INTEGER NOT NULL DEFAULT 1,
    "method" TEXT NOT NULL DEFAULT 'plurality',
    "order" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "election_positions_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_candidates" (
    "position_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "manifesto" TEXT NOT NULL,

    PRIMARY KEY ("position_id", "student_id"),
    CONSTRAINT "election_candidates_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "election_positions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "election_candidates_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "voting_sessions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "election_id" INTEGER NOT NULL,
    "token_hash" TEXT NOT NULL,
    "voter_hash" TEXT,
    "used_at" DATETIME,
    CONSTRAINT "voting_sessions_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ballots" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "election_id" INTEGER NOT NULL,
    "session_id" INTEGER NOT NULL,
    CONSTRAINT "ballots_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ballots_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ballot_votes" (
    "ballot_id" INTEGER NOT NULL,
    "position_id" INTEGER NOT NULL,
    "candidate_id" INTEGER NOT NULL,
    "preference" INTEGER NOT NULL,

    PRIMARY KEY ("ballot_id", "position_id", "candidate_id"),
    CONSTRAINT "ballot_votes_ballot_id_fkey" FOREIGN KEY ("ballot_id") REFERENCES "ballots" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ballot_votes_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "election_positions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ballot_votes_position_id_candidate_id_fkey" FOREIGN KEY ("position_id", "candidate_id") REFERENCES "election_candidates" ("position_id", "student_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_results" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "position_id" INTEGER NOT NULL,
    CONSTRAINT "election_results_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "election_positions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_winners" (
    "result_id" INTEGER NOT NULL,
    "position_id" INTEGER NOT NULL,
    "candidate_id" INTEGER NOT NULL,
    "rank" INTEGER NOT NULL,

    PRIMARY KEY ("result_id", "candidate_id"),
    CONSTRAINT "election_winners_result_id_fkey" FOREIGN KEY ("result_id") REFERENCES "election_results" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "election_winners_position_id_candidate_id_fkey" FOREIGN KEY ("position_id", "candidate_id") REFERENCES "election_candidates" ("position_id", "student_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_result_rounds" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "result_id" INTEGER NOT NULL,
    "round_number" INTEGER NOT NULL,
    "runoff" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "election_result_rounds_result_id_fkey" FOREIGN KEY ("result_id") REFERENCES "election_results" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_round_tallies" (
    "round_id" INTEGER NOT NULL,
    "position_id" INTEGER NOT NULL,
    "candidate_id" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,

    PRIMARY KEY ("round_id", "candidate_id"),
    CONSTRAINT "election_round_tallies_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "election_result_rounds" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "election_round_tallies_position_id_candidate_id_fkey" FOREIGN KEY ("position_id", "candidate_id") REFERENCES "election_candidates" ("position_id", "student_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "election_round_eliminated" (
    "round_id" INTEGER NOT NULL,
    "position_id" INTEGER NOT NULL,
    "candidate_id" INTEGER NOT NULL,

    PRIMARY KEY ("round_id", "candidate_id"),
    CONSTRAINT "election_round_eliminated_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "election_result_rounds" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "election_round_eliminated_position_id_candidate_id_fkey" FOREIGN KEY ("position_id", "candidate_id") REFERENCES "election_candidates" ("position_id", "student_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "student_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metadata" TEXT,
    CONSTRAINT "notifications_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "accessibility_settings" (
    "student_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "font_family" TEXT NOT NULL DEFAULT 'default',
    "font_size" REAL NOT NULL DEFAULT 1,
    "reduce_motion" BOOLEAN NOT NULL DEFAULT false,
    "high_contrast" BOOLEAN NOT NULL DEFAULT false,
    "pointer_size" TEXT NOT NULL DEFAULT 'default',
    "line_spacing" TEXT NOT NULL DEFAULT 'default',
    "word_spacing" TEXT NOT NULL DEFAULT 'default',
    CONSTRAINT "accessibility_settings_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "students" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "course_code" TEXT,
    "course_mode" TEXT,
    "course_location" TEXT,
    "course_start_date" DATETIME,
    "is_super_admin" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "students_course_code_fkey" FOREIGN KEY ("course_code") REFERENCES "courses" ("code") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "students_course_code_course_mode_course_location_fkey" FOREIGN KEY ("course_code", "course_mode", "course_location") REFERENCES "course_offerings" ("code", "mode", "location") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "election_attendances_voter_hash_key" ON "election_attendances"("voter_hash");

-- CreateIndex
CREATE UNIQUE INDEX "election_positions_election_id_order_key" ON "election_positions"("election_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "voting_sessions_token_hash_key" ON "voting_sessions"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "voting_sessions_voter_hash_key" ON "voting_sessions"("voter_hash");

-- CreateIndex
CREATE UNIQUE INDEX "voting_sessions_election_id_voter_hash_key" ON "voting_sessions"("election_id", "voter_hash");

-- CreateIndex
CREATE UNIQUE INDEX "ballots_session_id_key" ON "ballots"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "ballot_votes_ballot_id_position_id_preference_key" ON "ballot_votes"("ballot_id", "position_id", "preference");

-- CreateIndex
CREATE UNIQUE INDEX "election_results_position_id_key" ON "election_results"("position_id");

-- CreateIndex
CREATE UNIQUE INDEX "election_result_rounds_result_id_round_number_key" ON "election_result_rounds"("result_id", "round_number");

-- CreateIndex
CREATE INDEX "notifications_student_id_idx" ON "notifications"("student_id");

-- CreateIndex
CREATE INDEX "notifications_student_id_type_idx" ON "notifications"("student_id", "type");

-- CreateIndex
CREATE INDEX "notifications_id_student_id_idx" ON "notifications"("id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_email_key" ON "students"("email");
