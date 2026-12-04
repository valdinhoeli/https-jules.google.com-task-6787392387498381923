package com.iptv.player4k.player

import android.content.Context
import android.opengl.GLES20
import androidx.media3.common.Effect
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram

/**
 * "Melhorar imagem" de canais, filmes e séries, na placa de vídeo:
 * - nitidez adaptativa (estilo CAS: reforça bordas suaves e quase não mexe no que já é contrastado,
 *   então não cria halo nem realça chiado/blocos de canais comprimidos), um pouco de contraste e de cor;
 * - nível Máximo: antes da nitidez, aumenta vídeo SD/HD para Full HD com interpolação bicúbica
 *   (Catmull-Rom), mais definida que a ampliação comum da tela.
 * Nada roda em vídeo 4K, que já é nítido e custaria caro em TV Box.
 */
@UnstableApi
object ImageEnhancer {
    const val OFF = 0
    const val LIGHT = 1
    const val STRONG = 2
    const val MAX = 3

    /** Filtros do nível (lista vazia = desligado). */
    fun effects(level: Int): List<Effect> = when (level) {
        LIGHT -> listOf(EnhanceEffect(sharpen = 0.40f, contrast = 0.05f, saturation = 0.08f))
        STRONG -> listOf(EnhanceEffect(sharpen = 0.80f, contrast = 0.10f, saturation = 0.14f))
        MAX -> listOf(UpscaleEffect(1080), EnhanceEffect(sharpen = 1.0f, contrast = 0.10f, saturation = 0.14f))
        else -> emptyList()
    }

    /** Acima disto (4K) o filtro não age. */
    private const val MAX_PIXELS = 1920 * 1088

    class EnhanceEffect(val sharpen: Float, val contrast: Float, val saturation: Float) : GlEffect {
        override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
            EnhanceProgram(this, useHdr)

        override fun isNoOp(inputWidth: Int, inputHeight: Int): Boolean =
            inputWidth.toLong() * inputHeight > MAX_PIXELS || (sharpen <= 0f && contrast == 0f && saturation == 0f)
    }

    private class EnhanceProgram(private val e: EnhanceEffect, useHdr: Boolean) :
        BaseGlShaderProgram(/* useHighPrecisionColorComponents= */ useHdr, /* texturePoolCapacity= */ 1) {

        private val program: GlProgram = try {
            GlProgram(VERTEX, FRAGMENT)
        } catch (ex: GlUtil.GlException) {
            throw VideoFrameProcessingException(ex)
        }
        private var texel = floatArrayOf(0f, 0f)

        init {
            program.setBufferAttribute(
                "aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE,
            )
        }

        override fun configure(inputWidth: Int, inputHeight: Int): Size {
            texel = floatArrayOf(1f / inputWidth.coerceAtLeast(1), 1f / inputHeight.coerceAtLeast(1))
            return Size(inputWidth, inputHeight)
        }

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            try {
                program.use()
                program.setSamplerTexIdUniform("uTexSampler", inputTexId, /* texUnitIndex= */ 0)
                program.setFloatsUniform("uTexelSize", texel)
                program.setFloatUniform("uSharpen", e.sharpen)
                program.setFloatUniform("uContrast", e.contrast)
                program.setFloatUniform("uSaturation", e.saturation)
                program.bindAttributesAndUniforms()
                GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
                GlUtil.checkGlError()
            } catch (ex: GlUtil.GlException) {
                throw VideoFrameProcessingException(ex, presentationTimeUs)
            }
        }

        override fun release() {
            super.release()
            try {
                program.delete()
            } catch (ex: GlUtil.GlException) {
                throw VideoFrameProcessingException(ex)
            }
        }
    }

    /** Aumenta vídeo abaixo de [height] linhas para [height] (mantém a proporção). Vídeo já grande passa direto. */
    class UpscaleEffect(val height: Int) : GlEffect {
        override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram = UpscaleProgram(height, useHdr)

        override fun isNoOp(inputWidth: Int, inputHeight: Int): Boolean =
            inputWidth <= 0 || inputHeight <= 0 || inputHeight * 10 >= height * 9
    }

    private class UpscaleProgram(private val height: Int, useHdr: Boolean) :
        BaseGlShaderProgram(/* useHighPrecisionColorComponents= */ useHdr, /* texturePoolCapacity= */ 1) {

        /**
         * A ampliação bicúbica precisa de precisão alta na placa de vídeo (Mali-400/450 de TV Box não
         * têm): sem ela, o quadro só passa adiante do tamanho original, sem estragar a imagem.
         */
        private val highp: Boolean = runCatching {
            val range = IntArray(2)
            val precision = IntArray(1)
            GLES20.glGetShaderPrecisionFormat(GLES20.GL_FRAGMENT_SHADER, GLES20.GL_HIGH_FLOAT, range, 0, precision, 0)
            precision[0] >= 16
        }.getOrDefault(false)

        private val program: GlProgram = try {
            GlProgram(VERTEX, if (highp) UPSCALE_FRAGMENT else COPY_FRAGMENT)
        } catch (ex: GlUtil.GlException) {
            throw VideoFrameProcessingException(ex)
        }
        private var inSize = floatArrayOf(1f, 1f)

        init {
            program.setBufferAttribute(
                "aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE,
            )
        }

        override fun configure(inputWidth: Int, inputHeight: Int): Size {
            inSize = floatArrayOf(inputWidth.coerceAtLeast(1).toFloat(), inputHeight.coerceAtLeast(1).toFloat())
            if (!highp || inputHeight * 10 >= height * 9) return Size(inputWidth, inputHeight)
            val w = (inputWidth.toLong() * height / inputHeight.coerceAtLeast(1)).toInt().let { it + (it and 1) }
            return Size(w.coerceIn(2, 4096), height)
        }

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            try {
                program.use()
                program.setSamplerTexIdUniform("uTexSampler", inputTexId, /* texUnitIndex= */ 0)
                if (highp) program.setFloatsUniform("uInSize", inSize)
                program.bindAttributesAndUniforms()
                GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
                GlUtil.checkGlError()
            } catch (ex: GlUtil.GlException) {
                throw VideoFrameProcessingException(ex, presentationTimeUs)
            }
        }

        override fun release() {
            super.release()
            try {
                program.delete()
            } catch (ex: GlUtil.GlException) {
                throw VideoFrameProcessingException(ex)
            }
        }
    }

    private const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = vec2(aFramePosition.x * 0.5 + 0.5, aFramePosition.y * 0.5 + 0.5);
}
"""

    /** Nitidez adaptativa (CAS), contraste e saturação. Precisão alta: em 1080p o passo de 1 pixel some na média. */
    private const val FRAGMENT = """
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexSampler;
uniform vec2 uTexelSize;
uniform float uSharpen;
uniform float uContrast;
uniform float uSaturation;
varying vec2 vTexSamplingCoord;
void main() {
  vec4 c4 = texture2D(uTexSampler, vTexSamplingCoord);
  vec3 c = c4.rgb;
  vec3 n = texture2D(uTexSampler, vTexSamplingCoord + vec2(0.0, uTexelSize.y)).rgb;
  vec3 s = texture2D(uTexSampler, vTexSamplingCoord - vec2(0.0, uTexelSize.y)).rgb;
  vec3 e = texture2D(uTexSampler, vTexSamplingCoord + vec2(uTexelSize.x, 0.0)).rgb;
  vec3 w = texture2D(uTexSampler, vTexSamplingCoord - vec2(uTexelSize.x, 0.0)).rgb;
  vec3 mn = min(c, min(min(n, s), min(e, w)));
  vec3 mx = max(c, max(max(n, s), max(e, w)));
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.0001)), 0.0, 1.0));
  vec3 wgt = amp * (-1.0 / mix(8.0, 5.0, uSharpen));
  vec3 col = uSharpen > 0.0 ? (c + (n + s + e + w) * wgt) / (1.0 + 4.0 * wgt) : c;
  col = (col - 0.5) * (1.0 + uContrast) + 0.5;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 1.0 + uSaturation);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), c4.a);
}
"""

    /** Cópia simples (placa de vídeo sem precisão alta para a ampliação). */
    private const val COPY_FRAGMENT = """
precision mediump float;
uniform sampler2D uTexSampler;
varying vec2 vTexSamplingCoord;
void main() {
  gl_FragColor = texture2D(uTexSampler, vTexSamplingCoord);
}
"""

    /** Ampliação bicúbica Catmull-Rom com 9 leituras bilineares (a textura de entrada usa filtro linear). */
    private const val UPSCALE_FRAGMENT = """
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexSampler;
uniform vec2 uInSize;
varying vec2 vTexSamplingCoord;
void main() {
  vec2 pos = vTexSamplingCoord * uInSize;
  vec2 t1 = floor(pos - 0.5) + 0.5;
  vec2 f = pos - t1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 t0 = (t1 - 1.0) / uInSize;
  vec2 t3 = (t1 + 2.0) / uInSize;
  vec2 t12 = (t1 + w2 / w12) / uInSize;
  vec4 r = vec4(0.0);
  r += texture2D(uTexSampler, vec2(t0.x, t0.y)) * w0.x * w0.y;
  r += texture2D(uTexSampler, vec2(t12.x, t0.y)) * w12.x * w0.y;
  r += texture2D(uTexSampler, vec2(t3.x, t0.y)) * w3.x * w0.y;
  r += texture2D(uTexSampler, vec2(t0.x, t12.y)) * w0.x * w12.y;
  r += texture2D(uTexSampler, vec2(t12.x, t12.y)) * w12.x * w12.y;
  r += texture2D(uTexSampler, vec2(t3.x, t12.y)) * w3.x * w12.y;
  r += texture2D(uTexSampler, vec2(t0.x, t3.y)) * w0.x * w3.y;
  r += texture2D(uTexSampler, vec2(t12.x, t3.y)) * w12.x * w3.y;
  r += texture2D(uTexSampler, vec2(t3.x, t3.y)) * w3.x * w3.y;
  gl_FragColor = clamp(r, 0.0, 1.0);
}
"""
}
