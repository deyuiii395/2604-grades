from pathlib import Path
import base64
import argparse
import json
root=Path(__file__).parent
parser = argparse.ArgumentParser()
parser.add_argument('--backup', type=Path, default=root/'published-book.json')
parser.add_argument('--output', type=Path, default=root/'index.html')
args = parser.parse_args()
embedded = ''
if args.backup.is_file():
    backup = json.loads(args.backup.read_text(encoding='utf-8-sig'))
    if not isinstance(backup, dict) or not all(key in backup for key in ('students', 'exams', 'scores')):
        raise ValueError('请选择网站导出的完整 JSON 备份')
    payload = json.dumps(backup, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    embedded = '<script id="published-book" type="application/json">' + payload.replace('<', r'\u003c') + '</script>'
elif args.backup != root/'published-book.json':
    raise FileNotFoundError(args.backup)
css=(root/'style.css').read_text()
app=(root/'app.js').read_text()
modules = '\n'.join((root/name).read_text() for name in ('homework.js','published-exams.js','subject-detail.js','advice-practice.js','advice.js','grading.js'))
app=app.replace('window.MingGrades=',modules+'\nwindow.MingGrades=',1)
js=(root/'vendor/fflate.js').read_text()+'\n'+(root/'excel.js').read_text()+'\n'+app
emblem=base64.b64encode((root/'emblem.png').read_bytes()).decode()
html='''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>明·成长｜2604成绩管理</title><meta name="description" content="适合初一的成绩记录与分析，本地浏览器保存，支持备份恢复"><style>'''+css+'''</style></head><body><div id="app"></div>'''+embedded+'''<script>const EMBLEM="'''+emblem+'''";\n'''+js+'''</script></body></html>'''
args.output.write_text(html, encoding='utf-8')
print(args.output, args.output.stat().st_size, 'bytes')
