-- Up Migration

-- Rows the application cannot run without, so they are a migration, not a seed.
insert into roles (key, name, level) values
  ('general_member', 'General Member', 1),
  ('committee', 'Committee', 2),
  ('hr_member', 'HR Member', 2),
  ('trainee', 'Trainee', 3),
  ('representative', 'Representative', 4),
  ('research_head', 'Research Head', 4),
  ('it_head', 'IT Head', 4),
  ('hr_head', 'HR Head', 4),
  ('department_head', 'Department Head', 4),
  ('dg', 'Director General', 5),
  ('md', 'Managing Director', 6);

insert into cards (tier, level, name) values
  ('metal', 'A', 'Metal-A'), ('metal', 'B', 'Metal-B'), ('metal', 'C', 'Metal-C'), ('metal', 'D', 'Metal-D'),
  ('silver', 'A', 'Silver-A'), ('silver', 'B', 'Silver-B'), ('silver', 'C', 'Silver-C'), ('silver', 'D', 'Silver-D'),
  ('gold', 'A', 'Gold-A'), ('gold', 'B', 'Gold-B'), ('gold', 'C', 'Gold-C'), ('gold', 'D', 'Gold-D'),
  ('diamond', 'A', 'Diamond-A'), ('diamond', 'B', 'Diamond-B'), ('diamond', 'C', 'Diamond-C'), ('diamond', 'D', 'Diamond-D');

insert into departments (name, head_role_key) values
  ('Research', 'research_head'),
  ('IT', 'it_head'),
  ('HR', 'hr_head');
