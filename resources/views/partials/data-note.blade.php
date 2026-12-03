@if($dataError)<p class="service-demo-note web-error" role="status"><x-icon name="info" /><span>{{ $dataError }}</span></p>
@elseif($demo)<p class="service-demo-note"><x-icon name="info" /><span>Mode contoh. Posisi armada, fasilitas, dan jadwal menggunakan data ilustrasi.</span></p>@endif
