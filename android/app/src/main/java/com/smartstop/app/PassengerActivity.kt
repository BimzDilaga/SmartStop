package com.smartstop.app

import android.app.Activity
import android.app.Fragment
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import com.smartstop.app.passenger.PassengerHomeFragment

class PassengerActivity : Activity() {

    private lateinit var navigation: List<TextView>
    private var activePage = 0

    private val pages = listOf(
        "Beranda", "Peta", "Koridor", "Lapor Masalah", "Profil"
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_passenger)
        applySystemBarInsets()

        navigation = listOf(
            findViewById(R.id.navHome),
            findViewById(R.id.navMap),
            findViewById(R.id.navCorridor),
            findViewById(R.id.navReport),
            findViewById(R.id.navProfile)
        )

        if (intent.getStringExtra("ROLE") == "sopir") {
            val labels = listOf("Beranda", "Jadwal", "Perjalanan", "Lapor", "Profil")
            navigation.forEachIndexed { index, tab ->
                tab.text = labels[index]
                if (index == 1) tab.setCompoundDrawablesWithIntrinsicBounds(0, R.drawable.ic_schedule, 0, 0)
            }
        }

        navigation.forEachIndexed { index, view ->
            view.setOnClickListener { openPage(index) }
        }

        activePage = savedInstanceState?.getInt("activePage") ?: 0
        if (savedInstanceState == null) {
            openPage(activePage)
        } else {
            updateNavigation(activePage)
        }
    }

    fun openPage(index: Int) {
        if (index !in pages.indices) return
        fragmentManager.popBackStackImmediate(null, android.app.FragmentManager.POP_BACK_STACK_INCLUSIVE)
        activePage = index
        updateNavigation(index)

        val driver = intent.getStringExtra("ROLE") == "sopir"
        val fragment: Fragment = when {
            !driver && (index == 1 || index == 2) -> PassengerStopsFragment().apply {
                arguments = Bundle().apply { putBoolean("map", index == 1) }
            }
            index == 3 || index == 2 -> WorkFragment().apply {
                arguments = Bundle().apply { putString("mode", if (index == 3) "reports" else if (driver) "trips" else "corridors") }
            }
            index == 4 || index == 1 || driver -> ServiceFragment().apply {
                arguments = Bundle().apply { putInt("page", index) }
            }
            index == 0 -> PassengerHomeFragment()
            else -> PlaceholderFragment().apply {
                arguments = Bundle().apply {
                    putString("TITLE", pages[index])
                }
            }
        }

        fragmentManager.beginTransaction()
            .setCustomAnimations(android.R.animator.fade_in, android.R.animator.fade_out).replace(R.id.fragmentContainer, fragment)
            .commit()
    }

    fun openWorkPage(mode: String) {
        val fragment = WorkFragment().apply {
            arguments = Bundle().apply { putString("mode", mode) }
        }
        fragmentManager.beginTransaction().setCustomAnimations(android.R.animator.fade_in, android.R.animator.fade_out).replace(R.id.fragmentContainer, fragment).addToBackStack(null).commit()
    }

    private fun updateNavigation(index: Int) {
        navigation.forEachIndexed { i, view ->
            val selected = i == index
            val color = Color.parseColor(if (selected) "#204BD8" else "#94A3B8")
            view.setTextColor(color)
            view.compoundDrawableTintList = ColorStateList.valueOf(color)
            view.setTypeface(null, if (selected) Typeface.BOLD else Typeface.NORMAL)
            view.isSelected = selected
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putInt("activePage", activePage)
        super.onSaveInstanceState(outState)
    }
}

class PlaceholderFragment : Fragment() {
    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return TextView(inflater.context).apply {
            text = arguments?.getString("TITLE") ?: ""
            textSize = 24f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#172033"))
            setTypeface(null, Typeface.BOLD)
        }
    }
}
