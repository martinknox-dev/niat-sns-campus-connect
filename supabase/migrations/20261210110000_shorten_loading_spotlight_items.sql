-- Tighten existing starter spotlight highlights to ultra-concise 1-line entries
UPDATE public.loading_highlights
SET content = CASE
  WHEN content LIKE 'Break complex pull requests%' THEN 'Small pull requests get reviewed twice as fast.'
  WHEN content LIKE 'Save recurring form values%' THEN 'Save details once in Autofill for 1-click form fills.'
  WHEN content LIKE 'Read error messages word by word%' THEN 'Read the error message first; half the fix is there.'
  WHEN content LIKE 'Always check affected row counts%' THEN 'Always verify affected row counts after database writes.'
  WHEN content LIKE 'Pin active event passes%' THEN 'Open your event pass early for instant QR check-in.'
  ELSE content
END,
author_source = CASE
  WHEN author_source = 'Engineering Habit' THEN 'Engineering'
  WHEN author_source = 'SQL Practice' THEN 'SQL Tip'
  ELSE author_source
END
WHERE content LIKE 'Break complex pull requests%'
   OR content LIKE 'Save recurring form values%'
   OR content LIKE 'Read error messages word by word%'
   OR content LIKE 'Always check affected row counts%'
   OR content LIKE 'Pin active event passes%';
