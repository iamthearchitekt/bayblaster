const fs = require('fs');
const Jimp = require('jimp');
const png2icons = require('png2icons');

const imagePath = 'C:\\Users\\archi\\Downloads\\ChatGPT Image Mar 4, 2026, 02_53_15 PM.png';

async function generateTransparentIcon() {
    try {
        const image = await Jimp.read(imagePath);

        // Convert pure black (or near black) pixels to transparent
        image.scan(0, 0, image.bitmap.width, image.bitmap.height, function (x, y, idx) {
            const r = this.bitmap.data[idx + 0];
            const g = this.bitmap.data[idx + 1];
            const b = this.bitmap.data[idx + 2];

            // If near black
            if (r < 15 && g < 15 && b < 15) {
                this.bitmap.data[idx + 3] = 0; // Alpha = 0
            }
        });

        const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
        const outputBuffer = png2icons.createICO(buffer, png2icons.HERMITE, 0, true, true);

        if (outputBuffer) {
            fs.writeFileSync('src/assets/icon.ico', outputBuffer);
            console.log('Transparent icon generated successfully!');
        } else {
            console.error('Failed to create icon.');
        }

    } catch (err) {
        console.error('Error generating icon:', err);
    }
}

generateTransparentIcon();
