enum UserRole {
	Committee,
	Voter,
}
enum ElectionStatus {
	Upcoming,
	Active,
	Closed,
}

export class User {
	constructor(
		public user_id: number,
		public user_email: string,
		public user_firstname: string,
		public user_lastname: string,
		public user_created_at: Date,
		public user_faculty: string,
		public user_course: string,
		public user_course_startdate: Date,
	) {}
}

export class Club {
	constructor(
		public club_id: number,
		public club_name: string,
		public club_desc: string,
		public club_icon: string,
		public club_admin_id: number,
		public club_members: number[],
		public club_created_at: Date,
	) {}
}

export class Election {
	constructor(
		public election_id: number,
		public election_title: string,
		public election_desc: string,
		public election_starttime: Date,
		public election_endtime: Date,
		public election_status: ElectionStatus, // derived from starttime and endtime
		public election_created_by: number,
		public election_created_at: Date,
		public election_candidates: ElectionCandidate[],
		public election_members: ElectionMember[],
	) {}
}

export class ElectionPosition {
	constructor(
		public position_id: number,
		public election_id: number,
		public position_title: string,
	) {}
}

export class ElectionMember {
	constructor(
		public election_id: number,
		public user_id: number,
		public user_role: UserRole,
	) {}
}

export class ElectionCandidate {
	constructor(
		public candidate_id: number,
		public election_id: number,
		public position_id: number,
		public user_id: number,
		public candidate_manifesto: string,
	) {}
}

export class VotingToken {
	constructor(
		public token_id: number,
		public voter_id: number,
		public election_id: number,
		public token_hash: string,
		public token_used: boolean = false,
	) {}
}

export abstract class Vote {
	constructor(
		public vote_id: number,
		public token_hash: string,
		public election_id: number,
		public position_id: number,
		public voted_at: Date,
	) {}
}

export class CategoricalVote extends Vote {
	constructor(
		vote_id: number,
		token_hash: string,
		election_id: number,
		position_id: number,
		public candidate_id: number,
		voted_at: Date,
	) {
		super(vote_id, token_hash, election_id, position_id, voted_at);
	}
}

export class OrdinalVote extends Vote {
	public currentIndex: number = 0;

	constructor(
		vote_id: number,
		token_hash: string,
		election_id: number,
		position_id: number,
		public candidate_ids: number[],
		voted_at: Date,
	) {
		super(vote_id, token_hash, election_id, position_id, voted_at);
	}

	getCurrentCandidate(): number | null {
		return this.candidate_ids[this.currentIndex] ?? null;
	}

	advance(): void {
		this.currentIndex++;
	}
}
