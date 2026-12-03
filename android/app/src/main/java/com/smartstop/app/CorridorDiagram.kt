package com.smartstop.app

import android.content.Context
import android.graphics.*
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs

/** Display-space waypoints shared with the website's StopMap. */
class CorridorDiagram(context: Context, attrs: AttributeSet) : View(context, attrs) {
    private val outbound = listOf(Triple(0,14,77), Triple(3,31,65), Triple(8,46,51), Triple(13,64,44), Triple(18,77,32), Triple(23,88,20))
    private val inbound = listOf(Triple(0,88,20), Triple(9,64,44), Triple(14,46,51), Triple(20,31,65), Triple(26,19,48), Triple(30,13,30), Triple(34,7,42), Triple(38,8,62), Triple(43,14,77))
    private val pen = Paint(Paint.ANTI_ALIAS_FLAG)
    private val density = resources.displayMetrics.density
    private var points = emptyList<PointF>()
    private val routePath = Path()
    private val river = Path()
    var bottomOverlay = 0
        set(value) { if (field != value) { field = value; invalidate() } }
    var stopNames = emptyList<String>()
        set(value) { field = value; invalidate() }
    var busMarkers = emptyMap<Int, String>()
        set(value) { field = value; invalidate() }
    var busStops = emptySet<Int>()
        set(value) { field = value; invalidate() }
    var selected = -1
        set(value) { field = value; invalidate() }
    var onSelect: (Int) -> Unit = {}
    private val routeHeight get() = (height - bottomOverlay).coerceAtLeast((height * 0.45f).toInt()).toFloat()

    fun setStops(orders: List<Int>, returning: Boolean) {
        val anchors = if (returning) inbound else outbound
        points = orders.map { order ->
            val endIndex = anchors.indexOfFirst { it.first >= order }.let { if (it < 0) anchors.lastIndex else it }
            val end = anchors[endIndex]
            val start = anchors[maxOf(0, endIndex - 1)]
            val fraction = ((order - start.first).toFloat() / maxOf(1, end.first - start.first)).coerceIn(0f, 1f)
            PointF((start.second + fraction * (end.second - start.second)) / 100,
                (start.third + fraction * (end.third - start.third)) / 100)
        }
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(Color.rgb(240,245,250))
        val drawingHeight = routeHeight
        pen.style = Paint.Style.STROKE
        pen.strokeWidth = density
        pen.color = Color.rgb(223,232,241)
        val grid = 80 * density
        var x = 20 * density
        while (x < width) {
            canvas.drawLine(x, 0f, x, height.toFloat(), pen)
            x += grid
        }
        var y = 20 * density
        while (y < height) {
            canvas.drawLine(0f, y, width.toFloat(), y, pen)
            y += grid
        }
        river.reset()
        river.moveTo(-20f, drawingHeight * 0.9f)
        river.cubicTo(width * 0.4f, drawingHeight * 0.6f, width * 0.5f, drawingHeight * 1.1f, width * 1.05f, drawingHeight * 0.72f)
        pen.color = Color.rgb(207,226,251)
        pen.strokeWidth = 14 * density
        pen.strokeCap = Paint.Cap.ROUND
        canvas.drawPath(river, pen)
        routePath.reset()
        points.forEachIndexed { index, point ->
            if (index == 0) routePath.moveTo(point.x * width, point.y * drawingHeight)
            else routePath.lineTo(point.x * width, point.y * drawingHeight)
        }
        pen.strokeJoin = Paint.Join.ROUND
        pen.color = Color.WHITE
        pen.strokeWidth = 9 * density
        canvas.drawPath(routePath, pen)
        pen.color = Color.rgb(71,128,240)
        pen.strokeWidth = 4 * density
        canvas.drawPath(routePath, pen)
        pen.style = Paint.Style.FILL
        points.forEachIndexed { index, point ->
            pen.color = Color.WHITE
            canvas.drawCircle(point.x * width, point.y * drawingHeight, 3.5f * density, pen)
            pen.color = Color.rgb(44,87,180)
            canvas.drawCircle(point.x * width, point.y * drawingHeight, 2 * density, pen)
            if (index == 0 || index == points.lastIndex || index == selected) {
                label(canvas, stopNames.getOrNull(index).orEmpty(), point, false)
            }
        }
        points.getOrNull(selected)?.let { point ->
            pen.color = Color.WHITE
            canvas.drawCircle(point.x * width, point.y * drawingHeight, 8 * density, pen)
            pen.color = Color.rgb(16,185,129)
            canvas.drawCircle(point.x * width, point.y * drawingHeight, 5.5f * density, pen)
        }
        (busStops + busMarkers.keys).forEach { index ->
            points.getOrNull(index)?.let { point ->
                label(canvas, busMarkers[index] ?: "Bus", point, true)
            }
        }
    }

    private fun label(canvas: Canvas, value: String, point: PointF, bus: Boolean) {
        if (value.isBlank()) return
        pen.typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        pen.textSize = 10 * density
        val maxWidth = width * 0.55f
        var text = value
        while (pen.measureText(text) > maxWidth && text.length > 2) text = text.dropLast(2) + "…"
        val labelWidth = pen.measureText(text) + 16 * density
        val labelHeight = 26 * density
        val left = (point.x * width - labelWidth / 2).coerceIn(8 * density, maxOf(8 * density, width - labelWidth - 8 * density))
        val top = (point.y * routeHeight - if (bus) 60 * density else 36 * density).coerceAtLeast(6 * density)
        pen.color = if (bus) Color.rgb(32,75,216) else Color.WHITE
        canvas.drawRoundRect(left, top, left + labelWidth, top + labelHeight, 8 * density, 8 * density, pen)
        pen.color = if (bus) Color.WHITE else Color.rgb(51,65,85)
        canvas.drawText(text, left + 8 * density, top + 17 * density, pen)
    }

    private var touchX = 0f
    private var touchY = 0f
    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.action) {
            MotionEvent.ACTION_DOWN -> { touchX = event.x; touchY = event.y; return true }
            MotionEvent.ACTION_UP -> {
                if (abs(event.x - touchX) > 20 * density || abs(event.y - touchY) > 20 * density) return true
                val nearest = points.indices.minByOrNull { index ->
                    val dx = points[index].x * width - event.x
                    val dy = points[index].y * routeHeight - event.y
                    dx * dx + dy * dy
                }
                if (nearest != null) {
                    val point = points[nearest]
                    if (abs(point.x * width - event.x) < 32 * density && abs(point.y * routeHeight - event.y) < 32 * density) {
                        performClick()
                        onSelect(nearest)
                    }
                }
                return true
            }
        }
        return true
    }
    override fun performClick(): Boolean { super.performClick(); return true }
}
