"""Build the separate TV companion; never installs or pairs it automatically."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import zipfile

ROOT=Path(__file__).resolve().parent
PROJECT=ROOT.parent
parser=argparse.ArgumentParser()
parser.add_argument('--toolchain',type=Path,required=True,help='Existing Smart TV project tools directory')
args=parser.parse_args()
TOOLS=args.toolchain.resolve()
JDK=next((TOOLS/'jdk').glob('*/bin'))
ANDROID_JAR=next((TOOLS/'android-platform').glob('*/android.jar'))
ANDROID_TOOLS=next((TOOLS/'android-build-tools').glob('*/aapt2.exe')).parent
BUILD=ROOT/'build'
BUILD.mkdir(exist_ok=True)
for name in ['gen','classes','dex','assets','res']:
    target=(BUILD/name).resolve()
    assert target.is_relative_to(BUILD.resolve()) and target.name==name
    if target.exists():shutil.rmtree(target)
    target.mkdir()
env=dict(os.environ)
env['JAVA_HOME']=str(JDK.parent)
env['PATH']=str(JDK)+os.pathsep+env.get('PATH','')
def run(*command):
    subprocess.run([str(x) for x in command],cwd=ROOT,env=env,check=True)

www=BUILD/'assets/www'
shutil.copytree(PROJECT/'mobile/dist',www)
shutil.copy2(PROJECT/'mobile/assets/myhome.png',www/'myhome-icon.png')
(www/'manifest.webmanifest').write_text(json.dumps({
    'id':'/myhome','name':'MyHome','short_name':'MyHome','display':'standalone',
    'scope':'/','background_color':'#070708','theme_color':'#070708',
    'icons':[{'src':'/myhome-icon.png','sizes':'1024x1024','type':'image/png','purpose':'any'}],
},indent=2))
index=(www/'index.html').read_text(encoding='utf-8')
tags='<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/myhome-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="MyHome"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="theme-color" content="#070708"><meta name="referrer" content="no-referrer">'
index=index.replace('</head>',tags+'</head>')
index=index.replace('width=device-width, initial-scale=1','width=device-width, initial-scale=1, viewport-fit=cover')
(www/'index.html').write_text(index,encoding='utf-8')
license_dir=BUILD/'assets/licenses'
license_dir.mkdir()
for name in ['ADB-LICENSE.txt','ZXING-LICENSE.txt','provenance.json']:
    shutil.copy2(ROOT/'vendor'/name,license_dir/name)
drawables=BUILD/'res/drawable'
shutil.copytree(ROOT/'res',BUILD/'res',dirs_exist_ok=True)
drawables.mkdir()
shutil.copy2(PROJECT/'mobile/assets/myhome.png',drawables/'icon.png')
run(ANDROID_TOOLS/'aapt2.exe','compile','--dir',BUILD/'res','-o',BUILD/'resources.zip')
run(ANDROID_TOOLS/'aapt2.exe','link','-o',BUILD/'resources.apk','-I',ANDROID_JAR,'--manifest',ROOT/'AndroidManifest.xml','--java',BUILD/'gen','-A',BUILD/'assets',BUILD/'resources.zip')
qr=ROOT/'vendor/zxing-core-3.5.3.jar'
sources=list((ROOT/'src').rglob('*.java'))+list((BUILD/'gen').rglob('*.java'))
run(JDK/'javac.exe','-encoding','UTF-8','--release','8','-classpath',str(ANDROID_JAR)+os.pathsep+str(qr),'-d',BUILD/'classes',*sources)
run(JDK/'java.exe','-cp',ANDROID_TOOLS/'lib/d8.jar','com.android.tools.r8.D8','--min-api','26','--lib',ANDROID_JAR,'--output',BUILD/'dex',*(BUILD/'classes').rglob('*.class'),qr)
with zipfile.ZipFile(BUILD/'resources.apk') as resources, zipfile.ZipFile(BUILD/'unsigned.apk','w') as apk:
    # Rewrite consistently: appending Python central records to aapt's ZIP can
    # leave UTF-8 header flags mismatched on Android's stricter ZIP reader.
    for info in resources.infolist():apk.writestr(info.filename,resources.read(info),compress_type=info.compress_type)
    for dex in (BUILD/'dex').glob('*.dex'):apk.write(dex,dex.name,compress_type=zipfile.ZIP_DEFLATED)
    apk.write(ROOT/'vendor/armeabi-v7a/libadb.so','lib/armeabi-v7a/libadb.so',compress_type=zipfile.ZIP_DEFLATED)
run(ANDROID_TOOLS/'zipalign.exe','-f','4',BUILD/'unsigned.apk',BUILD/'aligned.apk')
keystore=PROJECT/'.runtime/tv-companion-signing.p12'
if not keystore.exists():
    run(JDK/'keytool.exe','-genkeypair','-keystore',keystore,'-storetype','PKCS12','-storepass','local-myhome','-keypass','local-myhome','-alias','myhome','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=MyHome Local TV Controller')
output=BUILD/'myhome-tv-controller.apk'
run(JDK/'java.exe','-jar',ANDROID_TOOLS/'lib/apksigner.jar','sign','--ks',keystore,'--ks-pass','pass:local-myhome','--ks-key-alias','myhome','--out',output,BUILD/'aligned.apk')
run(JDK/'java.exe','-jar',ANDROID_TOOLS/'lib/apksigner.jar','verify','--verbose',output)
report={'apk':str(output),'sha256':hashlib.sha256(output.read_bytes()).hexdigest(),'bytes':output.stat().st_size,'installed':False,'target_sdk':34,'min_sdk':26,'abi':'armeabi-v7a','controller':'TV-hosted Home Screen app','pc_credentials_included':False}
(BUILD/'build-report.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
