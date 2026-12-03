@props(['name', 'label', 'value' => '', 'options' => [], 'variant' => 'from'])
<div class="native-stop-picker" data-stop-picker data-options="{{ json_encode(array_values($options)) }}">
    <input type="hidden" name="{{ $name }}" value="{{ $value }}">
    <button type="button" class="stop-field stop-trigger stop-{{ $variant }}" aria-label="{{ $label }}" aria-haspopup="dialog" data-open-stops><span>{{ $label }}</span><span class="stop-trigger-value"><span data-stop-label>{{ $value ?: 'Pilih halte' }}</span><span aria-hidden="true">⌄</span></span></button>
</div>
