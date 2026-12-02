from django.urls import path
from . import views

urlpatterns = [

    path('', views.ContactListCreateView.as_view(), name='contact-list-create'),

    path('<int:pk>/', views.ContactDetailView.as_view(), name='contact-detail'),

    path('leads/', views.LeadListCreateView.as_view(), name='lead-list-create'),

    path('leads/<int:pk>/', views.LeadDetailView.as_view(), name='lead-detail'),

]