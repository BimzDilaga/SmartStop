package com.smartstop.app

import android.app.Dialog
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.WindowManager
import android.widget.BaseAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.ListView
import android.widget.TextView

data class StopOption(val id: String, val name: String, val detail: String)

/** Shared sheet for selecting a stop and reading a route's ordered stops. */
object StopPicker {
    fun show(
        context: Context,
        title: String,
        subtitle: String,
        options: List<StopOption>,
        selectedId: String? = null,
        selectable: Boolean = true,
        countLabel: String = "halte",
        onSelect: (StopOption) -> Unit = {}
    ): Dialog {
        val dialog = Dialog(context)
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        dialog.setContentView(R.layout.dialog_stop_picker)
        dialog.findViewById<TextView>(R.id.pickerTitle).text = title
        dialog.findViewById<TextView>(R.id.pickerSubtitle).text = subtitle
        dialog.findViewById<Button>(R.id.pickerClose).setOnClickListener { dialog.dismiss() }
        val search = dialog.findViewById<EditText>(R.id.pickerSearch)
        search.hint = "Cari nama $countLabel…"
        val count = dialog.findViewById<TextView>(R.id.pickerCount)
        val list = dialog.findViewById<ListView>(R.id.pickerList)
        if (!selectable && options.size == 1) search.visibility = View.GONE
        var visible = options
        val adapter = object : BaseAdapter() {
            override fun getCount() = visible.size
            override fun getItem(position: Int) = visible[position]
            override fun getItemId(position: Int) = position.toLong()
            override fun getView(position: Int, recycled: View?, parent: ViewGroup): View {
                val row = recycled ?: LayoutInflater.from(context).inflate(R.layout.row_stop_choice, parent, false)
                val option = visible[position]
                val selected = option.id == selectedId
                row.setBackgroundResource(if (selected) R.drawable.bg_role_selected else R.drawable.bg_dashboard_card)
                row.findViewById<TextView>(R.id.choiceIcon).text =
                    if (selectable) "●" else (options.indexOf(option) + 1).toString()
                row.findViewById<TextView>(R.id.choiceName).text = option.name
                row.findViewById<TextView>(R.id.choiceDetail).text = option.detail
                row.findViewById<TextView>(R.id.choiceMark).text = if (selected) "✓" else if (selectable) "›" else ""
                return row
            }
        }
        list.adapter = adapter
        fun filter() {
            visible = options.filter { it.name.contains(search.text.toString().trim(), true) }
            count.text = when {
                !selectable && options.size == 1 -> "Informasi $countLabel"
                visible.isEmpty() -> "Pencarian tidak ditemukan"
                else -> "${visible.size} $countLabel"
            }
            adapter.notifyDataSetChanged()
        }
        search.addTextChangedListener(object : TextWatcher {
            override fun afterTextChanged(value: Editable?) = filter()
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
        })
        if (selectable) list.setOnItemClickListener { _, _, position, _ ->
            onSelect(visible[position])
            dialog.dismiss()
        }
        filter()
        val compact = !selectable && options.size == 1
        if (compact) {
            val width = context.resources.displayMetrics.widthPixels
            val padding = (40 * context.resources.displayMetrics.density).toInt()
            val row = adapter.getView(0, null, list)
            row.measure(View.MeasureSpec.makeMeasureSpec(width - padding, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED))
            list.layoutParams = android.widget.LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (row.measuredHeight + padding / 2).coerceAtMost((context.resources.displayMetrics.heightPixels * 0.45f).toInt()))
        }
        dialog.show()
        dialog.window?.apply {
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            setGravity(Gravity.BOTTOM)
            val displayHeight = context.resources.displayMetrics.heightPixels
            setLayout(ViewGroup.LayoutParams.MATCH_PARENT,
                if (compact) ViewGroup.LayoutParams.WRAP_CONTENT else (displayHeight * 0.84f).toInt())
            setDimAmount(0.32f)
            addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE or WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN)
            setWindowAnimations(R.style.SmartStop_DialogMotion)
        }
        return dialog
    }
}
