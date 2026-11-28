-- Zone A: implement full schema + RLS per SPEC §4–5.
-- Do not ship UI that assumes open tables. Enable RLS before client use.
-- Tables: profiles, study_groups, group_members, group_invites, courses,
-- assessments, user_course_goals, user_assessment_state, study_capacity
-- (+ course_reviews only if SHOULD after MUST).

-- Placeholder to reserve migration filename; replace with real DDL.
SELECT 1;
