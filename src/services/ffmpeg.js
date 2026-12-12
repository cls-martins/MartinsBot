/**
 * Serviços de processamento de imagens usando ffmpeg.
 *
 * @author MRX
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import webp from "node-webpmux";
import { TEMP_DIR } from "../config.js";
import { getRandomNumber, removeFileIfExists } from "../utils/index.js";
import { errorLog } from "../utils/logger.js";

class Ffmpeg {
  constructor() {
    this.tempDir = TEMP_DIR;
  }

  // execFile com argumentos separados: no Windows o cmd quebrava o filtro
  // do pixel (aspas simples) e caminho com espaço. Assim funciona igual
  // no PowerShell e no Linux.
  async _executeCommand(args) {
    return new Promise((resolve, reject) => {
      execFile("ffmpeg", ["-y", ...args], (error, stdout, stderr) => {
        if (error) {
          errorLog(`Command error: ${stderr}`);
          return reject(error);
        }
        resolve(stdout);
      });
    });
  }

  async _createTempFilePath(extension = "png") {
    return path.join(
      this.tempDir,
      `${getRandomNumber(10_000, 99_999)}.${extension}`
    );
  }

  async _extractFirstAnimatedWebpFrame(inputPath) {
    try {
      const image = new webp.Image();
      await image.load(inputPath);

      if (!image.frames?.length) {
        return null;
      }

      const [firstFrame] = await image.demux({ buffers: true, frame: 0 });
      const framePath = await this._createTempFilePath("webp");

      await fs.promises.writeFile(framePath, firstFrame);
      return framePath;
    } catch {
      return null;
    }
  }

  async applyBlur(inputPath, intensity = "7:5") {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", `boxblur=${intensity}`, outputPath]);
    return outputPath;
  }

  async convertToGrayscale(inputPath) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", "format=gray", outputPath]);
    return outputPath;
  }

  async mirrorImage(inputPath) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", "hflip", outputPath]);
    return outputPath;
  }

  async adjustContrast(inputPath, contrast = 1.2) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", `eq=contrast=${contrast}`, outputPath]);
    return outputPath;
  }

  async applyPixelation(inputPath) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", "scale=iw/6:ih/6,scale=iw*10:ih*10:flags=neighbor", outputPath]);
    return outputPath;
  }

  async rotateImage(inputPath) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", "transpose=1", outputPath]);
    return outputPath;
  }

  async invertColors(inputPath) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", "negate", outputPath]);
    return outputPath;
  }

  async applySepia(inputPath) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131", outputPath]);
    return outputPath;
  }

  async applySaturation(inputPath) {
    const outputPath = await this._createTempFilePath();
    await this._executeCommand(["-i", inputPath, "-vf", "eq=saturation=2.2", outputPath]);
    return outputPath;
  }

  async convertStickerToImage(inputPath) {
    const outputPath = await this._createTempFilePath();
    const extractedFramePath = await this._extractFirstAnimatedWebpFrame(inputPath);
    const sourcePath = extractedFramePath || inputPath;

    try {
      await this._executeCommand(["-i", sourcePath, outputPath]);
      return outputPath;
    } finally {
      if (extractedFramePath) {
        removeFileIfExists(extractedFramePath);
      }
    }
  }

  async convertGifToMp4(inputPath) {
    const outputPath = await this._createTempFilePath("mp4");
    await this._executeCommand(["-i", inputPath, "-movflags", "faststart", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-an", outputPath]);
    return outputPath;
  }

  async cleanup(filePath) {
    removeFileIfExists(filePath);
  }
}

export { Ffmpeg };
