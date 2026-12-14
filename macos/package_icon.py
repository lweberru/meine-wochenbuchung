#!/usr/bin/env python3
"""Package locally rendered PNGs in the documented ICNS chunk container."""
import struct
import sys
from pathlib import Path
source,target=map(Path,sys.argv[1:])
chunks=[]
for kind,name in [(b'ic07','icon_128x128.png'),(b'ic08','icon_256x256.png'),(b'ic09','icon_512x512.png'),(b'ic10','icon_512x512@2x.png')]:
    data=(source/name).read_bytes()
    chunks.append(kind+struct.pack('>I',len(data)+8)+data)
body=b''.join(chunks)
target.write_bytes(b'icns'+struct.pack('>I',len(body)+8)+body)
