@extends('layouts.site', ['rootClass'=>'landing service-page commerce-page service-'.$page])
@section('content')@if(!$demo)@include('partials.live-checkout',['stage'=>'pembayaran'])@else @include('partials.checkout') @endif @endsection
