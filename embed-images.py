#!/usr/bin/env python3
import base64
import os

# List of images to embed
images = [
    'admin-dashboard.png',
    'guards-staff-tab.png',
    'edit-staff-pending.png',
    'guards-tab.png',
    'create-guard-modal.png',
    'invite-supervisor-modal.png',
    'checkpoints-page.png',
    'create-assignment-modal.png',
    'reports-page.png',
    'supervisor-dashboard.png',
    'guard-login.png',
    'guard-dashboard.png',
    'qr-scanner.png',
    'incident-report.png'
]

# Read the HTML template
with open('PatrolScan-User-Guide-v1.0.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Embed each image
for image in images:
    path = f'public/{image}'
    if os.path.exists(path):
        with open(path, 'rb') as img:
            encoded = base64.b64encode(img.read()).decode('utf-8')
            # Replace the placeholder with base64 encoded image
            html = html.replace(f'public/{image}', f'data:image/png;base64,{encoded}')
        print(f'✓ Embedded {image}')
    else:
        print(f'✗ Missing {image}')

# Save the new version
with open('PatrolScan-User-Guide-v1.0-WithImages.html', 'w', encoding='utf-8') as f:
    f.write(html)

print('\n✓ Generated PatrolScan-User-Guide-v1.0-WithImages.html')
