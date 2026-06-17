import os
from PIL import Image

src_img = '/Users/tejamaheshneerukonda/.gemini/antigravity-ide/brain/156ffd5e-7365-4df3-b2d4-5f248865e2f5/streamhub_logo_1781724523873.png'
dest_dir = '/Users/tejamaheshneerukonda/Projects/LocalStreamingServer/frontend/public/icons'

os.makedirs(dest_dir, exist_ok=True)

with Image.open(src_img) as img:
    # Resize to 192x192
    img_192 = img.resize((192, 192), Image.Resampling.LANCZOS)
    img_192.save(os.path.join(dest_dir, 'icon-192x192.png'))
    
    # Resize to 512x512
    img_512 = img.resize((512, 512), Image.Resampling.LANCZOS)
    img_512.save(os.path.join(dest_dir, 'icon-512x512.png'))

print("Icons resized and saved successfully.")
