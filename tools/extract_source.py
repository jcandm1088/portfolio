#!/usr/bin/env python3
"""Extract the authoritative portfolio text from the author's Word source document.

Usage:  python3 tools/extract_source.py "/path/to/Portfolio source doc.docx" > source.json

This reads the .docx directly (python-docx). It never reads the website, so the
comparison in verify_site.js measures fidelity to the Word document itself.
The .docx is NOT stored in this repository.
"""
import json
import sys

import docx

doc = docx.Document(sys.argv[1])
paras = [p.text for p in doc.paragraphs if p.text.strip()]
json.dump({"paragraphs": paras}, sys.stdout, ensure_ascii=False, indent=1)
