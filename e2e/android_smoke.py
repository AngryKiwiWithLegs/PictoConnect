"""Installs the APK on a running emulator and walks through a first lesson, with the network off.

    python3 e2e/android_smoke.py PictoConnect-v1.0.0.apk

Screenshots go to e2e/screenshots/. Uses only adb and the Python standard library.
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

APP = 'com.angrykiwiwithlegs.pictoconnect'
SHOTS = Path(__file__).parent / 'screenshots'


def adb(*args, check=True, binary=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=180)
    if check and r.returncode:
        raise RuntimeError(f"adb {' '.join(args)}: {r.stderr.decode()}{r.stdout.decode()}")
    return r.stdout if binary else r.stdout.decode(errors='replace')


def screen():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml', check=False)
    xml = adb('shell', 'cat', '/sdcard/ui.xml', check=False)
    return list(ET.fromstring(xml).iter('node')) if xml.startswith('<?xml') else []


def find(match, timeout=30):
    end = time.time() + timeout
    while True:
        nodes = screen()
        for n in nodes:
            text = [n.get('resource-id', ''), n.get('content-desc', ''), n.get('text', '')]
            if any(re.fullmatch(match, t) for t in text):
                return n
            # The emulator's own apps sometimes stall while it starts up; dismiss that and carry on.
            if n.get('resource-id') == 'android:id/aerr_wait':
                tap_node(n)
        if time.time() > end:
            shot('failed')
            seen = [n.get('resource-id') or n.get('content-desc') or n.get('text') for n in nodes]
            raise AssertionError(f'"{match}" is not on the screen. On it: {[s for s in seen if s]}')
        time.sleep(1)


def tap_node(n):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))


def tap(match):
    tap_node(find(match))
    time.sleep(1)


def back():
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
    time.sleep(1)


def shot(name):
    SHOTS.mkdir(exist_ok=True)
    (SHOTS / f'android-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))


def say(sentence, picture):
    tap('sentence-input')
    adb('shell', 'input', 'text', sentence.replace(' ', '%s'))
    tap('send')
    print('  ', sentence, '->', find(f'picture: ({picture})').get('content-desc'))


def main(apk):
    adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable')
    adb('install', '-r', apk)
    adb('logcat', '-c')

    print('First start')
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    find('onboarding-stage', 60)
    shot('1-first-run')
    for _ in range(3):
        tap('onboarding-stage')
    find('start-session')
    shot('2-home')

    print('A lesson')
    tap('start-session')
    say('Do you want water', 'water')
    shot('3-lesson')
    tap('respond-yes')
    say('Does your arm hurt', 'arm|hurt|pain')
    tap('respond-lost')
    shot('4-lost')
    tap('say-board')
    shot('5-i-want-to-say')
    back()
    find('sentence-input')
    back()
    find('start-session')

    print('The words are still there after closing the app')
    tap('cards')
    find('.*water.*')
    shot('6-my-words')
    back()
    tap('my-data')
    find('about')
    shot('7-my-data')
    adb('shell', 'am', 'force-stop', APP)
    adb('install', '-r', apk)
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    tap('cards')
    find('.*water.*')

    log = adb('logcat', '-d', '-b', 'crash')
    assert APP not in log, log
    asks = adb('shell', 'dumpsys', 'package', APP)
    for permission in ('INTERNET', 'CAMERA'):
        assert f'android.permission.{permission}' not in asks, f'the offline app asks for {permission}'
    print('OK')


if __name__ == '__main__':
    main(sys.argv[1])
