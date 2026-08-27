import axios from 'axios'
// API 基址可经 VITE_TCM_API_URL 注入（云托管部署用绝对地址，默认同源 /api）
const API_BASE = ((import.meta.env.VITE_TCM_API_URL as string | undefined) ?? '/api').replace(/\/$/, '')
const BASE_PATH = ((import.meta.env.VITE_BASE_PATH as string | undefined) ?? '/').replace(/\/$/, '')
const request = axios.create({baseURL: API_BASE, timeout: 20000})
request.interceptors.request.use(config=>{const token=localStorage.getItem('token');if(token) config.headers.Authorization=`Bearer ${token}`;return config})
request.interceptors.response.use(res=>res.data,err=>{if(err.response?.status===401){localStorage.removeItem('token');localStorage.removeItem('user');location.href=`${BASE_PATH}/login`}return Promise.reject(err)})
export default request
