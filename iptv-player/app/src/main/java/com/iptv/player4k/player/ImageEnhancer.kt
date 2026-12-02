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
 * "Melhorar imagem" de canais, filmes e séries: um único filtro na placa de vídeo com nitidez
 * (máscara de nitidez), um pouco de contraste e de cor. Uma passada só por quadro (mais leve que
 * empilhar três efeitos) e nenhuma em vídeo 4K, que já é nítido e custaria caro em TV Box.
 */
@UnstableApi
object ImageEnhancer {
    const val OFF = 0
    const val LIGHT = 1
    const val STRONG = 2

    /** Filtros do nível (lista vazia = desligado). */
    fun effects(level: Int): List<Effect> = when (level) {
        LIGHT -> listOf(EnhanceEffect(sharpen = 0.35f, contrast = 0.06f, saturation = 0.08f))
        STRONG -> listOf(EnhanceEffect(sharpen = 0.70f, contrast = 0.12f, saturation = 0.15f))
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

    private const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = vec2(aFramePosition.x * 0.5 + 0.5, aFramePosition.y * 0.5 + 0.5);
}
"""

    /** Nitidez (original + (original − média dos vizinhos) × força), contraste e saturação. */
    private const val FRAGMENT = """
precision mediump float;
uniform sampler2D uTexSampler;
uniform vec2 uTexelSize;
uniform float uSharpen;
uniform float uContrast;
uniform float uSaturation;
varying vec2 vTexSamplingCoord;
void main() {
  vec4 c = texture2D(uTexSampler, vTexSamplingCoord);
  vec3 n = texture2D(uTexSampler, vTexSamplingCoord + vec2(0.0, uTexelSize.y)).rgb;
  vec3 s = texture2D(uTexSampler, vTexSamplingCoord - vec2(0.0, uTexelSize.y)).rgb;
  vec3 e = texture2D(uTexSampler, vTexSamplingCoord + vec2(uTexelSize.x, 0.0)).rgb;
  vec3 w = texture2D(uTexSampler, vTexSamplingCoord - vec2(uTexelSize.x, 0.0)).rgb;
  vec3 blur = (n + s + e + w) * 0.25;
  vec3 col = c.rgb + (c.rgb - blur) * uSharpen;
  col = (col - 0.5) * (1.0 + uContrast) + 0.5;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 1.0 + uSaturation);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
}
"""
}
