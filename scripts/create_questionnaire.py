#!/usr/bin/env python3
"""Create a client questionnaire from a private JSON file: create_questionnaire.py FILE.json
JSON: {name, client, tab, title, intro, sections: [{title, questions: [[question, hint], ...]}]}
Keep the JSON outside this public repository. Uses the signed-in Composio CLI. Prints the private link."""
import json, secrets, subprocess, sys

BASE = 'appSZz4NuPjcVEvQ1'
SHEET = '1qEa_f6_YHyFRAcPySZrSQCslW1s-iPwjRsEPgfcuYYE'

def run(slug, args):
    out = subprocess.run(['composio', 'execute', slug, '--data', json.dumps(args, ensure_ascii=False)], capture_output=True, text=True)
    result = json.loads(out.stdout or '{}')
    if not result.get('successful'):
        sys.exit(f"{slug} failed: {result.get('error') or out.stderr}")

form = json.load(open(sys.argv[1], encoding='utf-8'))
token = secrets.token_urlsafe(30)
link = f'https://futureproofagents.com/he/questionnaire/#{token}'
questions = [(s['title'], q, h) for s in form['sections'] for q, h in s['questions']]
rows = [{'fields': {'Key': f"{form['tab']}:q{i}", 'Client': form['client'], 'Token': token, 'Order': i, 'Section': s,
                    'Question ID': f'q{i}', 'Question': q, 'Hint': h}} for i, (s, q, h) in enumerate(questions, 1)]
run('GOOGLESHEETS_ADD_SHEET', {'spreadsheet_id': SHEET, 'properties': {'title': form['tab'], 'rightToLeft': True}})
run('GOOGLESHEETS_VALUES_UPDATE', {'spreadsheet_id': SHEET, 'range': f"'{form['tab']}'!A1:G{len(rows) + 1}", 'value_input_option': 'RAW',
    'values': [['סעיף', 'מספר', 'שאלה', 'תשובה', 'נענה דרך', 'עודכן (UTC)', 'מי ענה']] + [[s, i, q, '', '', '', ''] for i, (s, q, _) in enumerate(questions, 1)]})
for i in range(0, len(rows), 10):
    run('AIRTABLE_CREATE_RECORDS', {'baseId': BASE, 'tableIdOrName': 'Client Questionnaire Answers', 'records': rows[i:i + 10]})
run('AIRTABLE_CREATE_RECORDS', {'baseId': BASE, 'tableIdOrName': 'Client Questionnaires', 'records': [{'fields': {
    'Name': form['name'], 'Client': form['client'], 'Token': token, 'Title': form['title'], 'Intro': form['intro'],
    'Status': 'open', 'Sheet Tab': form['tab'], 'Link': link}}]})
print(link)
